import { computeBenchmarkComparison } from './benchmarkEngine.js';
import { computeTotalHoldingCost, computePortfolioCapitalMetrics } from './capitalMetrics.js';
import { computePortfolioFundamentalXRay } from '../portfolioXRay.js';
import { DEFAULT_BANK_INTEREST_RATE } from '../constants.js';

const MS_PER_DAY = 86400000;

function toDateMs(dateStr) {
  if (!dateStr) return NaN;
  const iso = String(dateStr).slice(0, 10);
  const t = new Date(`${iso}T00:00:00Z`).getTime();
  return Number.isFinite(t) ? t : NaN;
}

/**
 * Tính XIRR (Money-Weighted Return thường niên hóa %) từ chuỗi dòng tiền thực tế.
 * Sử dụng Newton-Raphson kết hợp Bisection fallback để bảo đảm hội tụ ổn định.
 */
export function computeXIRR(cashflows = []) {
  const valid = cashflows
    .filter(cf => Number.isFinite(cf.amount) && cf.amount !== 0 && Number.isFinite(toDateMs(cf.date)))
    .map(cf => ({ amount: cf.amount, t: toDateMs(cf.date) }))
    .sort((a, b) => a.t - b.t);

  if (valid.length < 2) return null;

  const hasNeg = valid.some(c => c.amount < 0);
  const hasPos = valid.some(c => c.amount > 0);
  if (!hasNeg || !hasPos) return null;

  const t0 = valid[0].t;
  const tEnd = valid[valid.length - 1].t;
  const totalDays = (tEnd - t0) / MS_PER_DAY;
  if (totalDays < 7) return null;

  const years = valid.map(c => (c.t - t0) / (365 * MS_PER_DAY));
  const npv = (rate) => {
    let sum = 0;
    for (let i = 0; i < valid.length; i++) {
      sum += valid[i].amount / Math.pow(1 + rate, years[i]);
    }
    return sum;
  };
  const dNpv = (rate) => {
    let sum = 0;
    for (let i = 0; i < valid.length; i++) {
      if (years[i] === 0) continue;
      sum -= (years[i] * valid[i].amount) / Math.pow(1 + rate, years[i] + 1);
    }
    return sum;
  };

  // Thử Newton-Raphson
  let rate = 0.12;
  for (let iter = 0; iter < 60; iter++) {
    const f = npv(rate);
    const df = dNpv(rate);
    if (Math.abs(f) < 1e-5) {
      const pct = rate * 100;
      if (Number.isFinite(pct) && pct > -99 && pct < 500) {
        return parseFloat(pct.toFixed(2));
      }
      break;
    }
    if (!Number.isFinite(df) || Math.abs(df) < 1e-10) break;
    const next = rate - f / df;
    if (!Number.isFinite(next) || next <= -0.99 || next > 10) break;
    rate = next;
  }

  // Bisection fallback trên [-0.95, 5.0]
  let lo = -0.95;
  let hi = 5.0;
  let fLo = npv(lo);
  let fHi = npv(hi);
  if (fLo * fHi > 0) return null;

  for (let i = 0; i < 80; i++) {
    const mid = (lo + hi) / 2;
    const fMid = npv(mid);
    if (Math.abs(fMid) < 1e-4 || Math.abs(hi - lo) < 1e-6) {
      return parseFloat(Math.max(-99, Math.min(500, mid * 100)).toFixed(2));
    }
    if (fLo * fMid <= 0) {
      hi = mid;
      fHi = fMid;
    } else {
      lo = mid;
      fLo = fMid;
    }
  }
  return null;
}

/**
 * Xây dựng chuỗi dòng tiền thực tế để tính XIRR cho danh mục (lọc theo startDate nếu có).
 */
function buildPortfolioCashflows({ buyOrders = [], sellOrders = [], dividends = [], totalMarketValue = 0, startDate = '' }) {
  const flows = [];
  const todayIso = new Date().toISOString().slice(0, 10);

  buyOrders.forEach(b => {
    const d = b.date ? String(b.date).slice(0, 10) : '';
    if (!d || (startDate && d < startDate)) return;
    const cost = Number(b.totalCost ?? ((b.quantity || 0) * (b.price || 0))) || 0;
    if (cost > 0) flows.push({ date: d, amount: -cost });
  });

  sellOrders.forEach(s => {
    const d = s.date ? String(s.date).slice(0, 10) : '';
    if (!d || (startDate && d < startDate)) return;
    const netRev = Number(
      s.netRevenue ?? s.totalRevenue ?? ((s.grossRevenue ?? ((s.quantity || 0) * (s.price || 0))) - (s.fee || 0) - (s.tax || 0))
    ) || 0;
    if (netRev > 0) flows.push({ date: d, amount: netRev });
  });

  (dividends || []).forEach(div => {
    if (div.type !== 'CASH') return;
    const d = div.date ? String(div.date).slice(0, 10) : '';
    if (!d || (startDate && d < startDate)) return;
    const amt = Number(div.netAmount || 0);
    if (amt > 0) flows.push({ date: d, amount: amt });
  });

  if (totalMarketValue > 0) {
    flows.push({ date: todayIso, amount: totalMarketValue });
  }

  return flows;
}

/**
 * Tính Max Drawdown, ngày chạm đáy và số ngày hồi phục từ đỉnh.
 */
function computeDrawdownStats(timeline = [], activeBenchmark = 'VNINDEX') {
  if (!timeline || timeline.length < 2) {
    return {
      maxDD: 0,
      benchMaxDD: 0,
      troughDate: null,
      recoveryDays: null,
      isRecovered: true,
    };
  }

  let peakWealth = 100 + (timeline[0].portfolioReturn || 0);
  let peakDate = timeline[0].date;
  let maxDD = 0;
  let maxDDPeakDate = peakDate;
  let maxDDTroughDate = peakDate;
  let maxDDPeakIdx = 0;
  let maxDDTroughIdx = 0;

  let benchMaxDD = 0;
  let benchPeak = 100 + ((activeBenchmark === 'VN30' && timeline[0].vn30Return != null) ? timeline[0].vn30Return : (timeline[0].vnindexReturn || 0));

  for (let i = 0; i < timeline.length; i++) {
    const pt = timeline[i];
    const w = Math.max(0.01, 100 + (pt.portfolioReturn || 0));
    if (w >= peakWealth) {
      peakWealth = w;
      peakDate = pt.date;
    } else {
      const dd = ((w - peakWealth) / peakWealth) * 100;
      if (dd < maxDD) {
        maxDD = dd;
        maxDDPeakDate = peakDate;
        maxDDTroughDate = pt.date;
        maxDDTroughIdx = i;
        maxDDPeakIdx = timeline.findIndex(x => x.date === peakDate);
      }
    }

    const bRet = (activeBenchmark === 'VN30' && pt.vn30Return != null) ? pt.vn30Return : (pt.vnindexReturn || 0);
    const bw = Math.max(0.01, 100 + bRet);
    if (bw > benchPeak) benchPeak = bw;
    const bdd = ((bw - benchPeak) / benchPeak) * 100;
    if (bdd < benchMaxDD) benchMaxDD = bdd;
  }

  // Tìm ngày hồi phục về lại đỉnh cũ sau maxDDTroughIdx
  let recoveryDays = null;
  let isRecovered = maxDD === 0;
  if (maxDD < 0 && maxDDPeakIdx >= 0) {
    const targetWealth = 100 + (timeline[maxDDPeakIdx].portfolioReturn || 0);
    for (let j = maxDDTroughIdx + 1; j < timeline.length; j++) {
      const w = 100 + (timeline[j].portfolioReturn || 0);
      if (w >= targetWealth) {
        const ms = toDateMs(timeline[j].date) - toDateMs(maxDDTroughDate);
        recoveryDays = Math.max(1, Math.round(ms / MS_PER_DAY));
        isRecovered = true;
        break;
      }
    }
  }

  return {
    maxDD: parseFloat(maxDD.toFixed(2)),
    benchMaxDD: parseFloat(benchMaxDD.toFixed(2)),
    peakDate: maxDDPeakDate,
    troughDate: maxDDTroughDate,
    recoveryDays,
    isRecovered,
  };
}

/**
 * Tính Upside/Downside Capture Ratio, Volatility, Sharpe & Calmar từ chuỗi lợi suất ngày.
 */
function computeCaptureAndRiskStats(timeline = [], activeBenchmark = 'VNINDEX', cagrPct = 0, maxDDPct = 0, riskFreeRate = DEFAULT_BANK_INTEREST_RATE) {
  if (!timeline || timeline.length < 3) {
    return {
      upsideCapture: 100,
      downsideCapture: 100,
      portVolatility: 0,
      benchVolatility: 0,
      sharpe: 0,
      calmar: 0,
    };
  }

  const portDaily = [];
  const benchDaily = [];
  let upPortSum = 0;
  let upBenchSum = 0;
  let upCount = 0;
  let downPortSum = 0;
  let downBenchSum = 0;
  let downCount = 0;

  for (let i = 1; i < timeline.length; i++) {
    const prev = timeline[i - 1];
    const curr = timeline[i];
    const p0 = Math.max(1, 100 + (prev.portfolioReturn || 0));
    const p1 = Math.max(1, 100 + (curr.portfolioReturn || 0));
    const b0Ret = (activeBenchmark === 'VN30' && prev.vn30Return != null) ? prev.vn30Return : (prev.vnindexReturn || 0);
    const b1Ret = (activeBenchmark === 'VN30' && curr.vn30Return != null) ? curr.vn30Return : (curr.vnindexReturn || 0);
    const b0 = Math.max(1, 100 + b0Ret);
    const b1 = Math.max(1, 100 + b1Ret);

    const rP = (p1 - p0) / p0;
    const rB = (b1 - b0) / b0;
    portDaily.push(rP);
    benchDaily.push(rB);

    if (rB > 0.0005) {
      upPortSum += rP;
      upBenchSum += rB;
      upCount++;
    } else if (rB < -0.0005) {
      downPortSum += rP;
      downBenchSum += rB;
      downCount++;
    }
  }

  const calcAnnualVol = (arr) => {
    if (arr.length < 2) return 0;
    const mean = arr.reduce((s, v) => s + v, 0) / arr.length;
    const variance = arr.reduce((s, v) => s + (v - mean) * (v - mean), 0) / (arr.length - 1);
    return parseFloat((Math.sqrt(variance) * Math.sqrt(252) * 100).toFixed(2));
  };

  const portVolatility = calcAnnualVol(portDaily);
  const benchVolatility = calcAnnualVol(benchDaily);

  const upsideCapture = upCount > 0 && upBenchSum > 1e-6
    ? Math.max(0, Math.min(250, Math.round((upPortSum / upBenchSum) * 100)))
    : 100;
  const downsideCapture = downCount > 0 && Math.abs(downBenchSum) > 1e-6
    ? Math.max(0, Math.min(250, Math.round((downPortSum / downBenchSum) * 100)))
    : 100;

  const sharpe = portVolatility > 0.5
    ? parseFloat(((cagrPct - riskFreeRate) / portVolatility).toFixed(2))
    : 0;
  const absDD = Math.abs(maxDDPct);
  const calmar = absDD > 0.5
    ? parseFloat((cagrPct / absDD).toFixed(2))
    : (cagrPct > 0 ? parseFloat((cagrPct / 5).toFixed(2)) : 0);

  return {
    upsideCapture,
    downsideCapture,
    portVolatility,
    benchVolatility,
    sharpe,
    calmar,
  };
}

/**
 * Xây dựng Ma trận Nhiệt Lợi Nhuận Theo Tháng & Năm (Năm × 12 Tháng + Cả Năm + Benchmark).
 */
export function computeMonthlyHeatmap(timeline = [], activeBenchmark = 'VNINDEX') {
  if (!timeline || timeline.length < 2) {
    return {
      rows: [],
      bestMonth: null,
      worstMonth: null,
      winningMonths: 0,
      totalMonths: 0,
      winMonthsPct: 0,
    };
  }

  // Lấy điểm cuối cùng của mỗi tháng YYYY-MM
  const monthEndPoints = new Map();
  for (let i = 0; i < timeline.length; i++) {
    const pt = timeline[i];
    if (!pt.date || pt.date.length < 7) continue;
    const ym = pt.date.slice(0, 7);
    monthEndPoints.set(ym, pt);
  }

  const sortedYMs = Array.from(monthEndPoints.keys()).sort();
  if (sortedYMs.length === 0) {
    return { rows: [], bestMonth: null, worstMonth: null, winningMonths: 0, totalMonths: 0, winMonthsPct: 0 };
  }

  const yearMap = new Map();
  let prevPortWealth = 100;
  let prevBenchWealth = 100;

  let bestMonth = null;
  let worstMonth = null;
  let winningMonths = 0;
  let totalMonths = 0;

  sortedYMs.forEach((ym) => {
    const pt = monthEndPoints.get(ym);
    const currPortWealth = Math.max(1, 100 + (pt.portfolioReturn || 0));
    const bRet = (activeBenchmark === 'VN30' && pt.vn30Return != null) ? pt.vn30Return : (pt.vnindexReturn || 0);
    const currBenchWealth = Math.max(1, 100 + bRet);

    const mPort = parseFloat((((currPortWealth - prevPortWealth) / prevPortWealth) * 100).toFixed(1));
    const mBench = parseFloat((((currBenchWealth - prevBenchWealth) / prevBenchWealth) * 100).toFixed(1));

    const [yearStr, monthStr] = ym.split('-');
    const year = Number(yearStr);
    const monthIdx = Number(monthStr) - 1;

    if (!yearMap.has(year)) {
      yearMap.set(year, {
        year,
        months: Array(12).fill(null),
        benchMonths: Array(12).fill(null),
        startPortWealth: prevPortWealth,
        endPortWealth: currPortWealth,
        startBenchWealth: prevBenchWealth,
        endBenchWealth: currBenchWealth,
      });
    }

    const row = yearMap.get(year);
    row.months[monthIdx] = mPort;
    row.benchMonths[monthIdx] = mBench;
    row.endPortWealth = currPortWealth;
    row.endBenchWealth = currBenchWealth;

    totalMonths++;
    if (mPort >= mBench) winningMonths++;

    const label = `T${monthStr}/${yearStr.slice(2)}`;
    if (!bestMonth || mPort > bestMonth.value) bestMonth = { label, value: mPort };
    if (!worstMonth || mPort < worstMonth.value) worstMonth = { label, value: mPort };

    prevPortWealth = currPortWealth;
    prevBenchWealth = currBenchWealth;
  });

  const rows = Array.from(yearMap.values())
    .sort((a, b) => b.year - a.year)
    .map(r => ({
      year: r.year,
      months: r.months,
      benchMonths: r.benchMonths,
      yearlyPort: parseFloat((((r.endPortWealth - r.startPortWealth) / r.startPortWealth) * 100).toFixed(1)),
      yearlyBench: parseFloat((((r.endBenchWealth - r.startBenchWealth) / r.startBenchWealth) * 100).toFixed(1)),
    }));

  return {
    rows,
    bestMonth,
    worstMonth,
    winningMonths,
    totalMonths,
    winMonthsPct: totalMonths > 0 ? parseFloat(((winningMonths / totalMonths) * 100).toFixed(1)) : 0,
  };
}

/**
 * Phân rã đóng góp hiệu suất theo Mã cổ phiếu và theo Nhóm ngành GICS.
 */
function computeAttribution({
  buyOrders = [],
  sellOrders = [],
  dividends = [],
  portfolio = [],
  marketPrices = {},
  fundamentalsMap = {},
  startDate = '',
  effectiveCapital = 1,
}) {
  const denom = Math.max(1, effectiveCapital);
  const symbolMap = new Map();

  const ensureSym = (rawSym) => {
    const sym = String(rawSym || '').toUpperCase();
    if (!sym) return null;
    if (!symbolMap.has(sym)) {
      const f = fundamentalsMap[sym] || {};
      symbolMap.set(sym, {
        symbol: sym,
        sector: f.sector || f.industry || 'Khác',
        realizedPL: 0,
        cashDiv: 0,
        unrealizedPL: 0,
        totalPL: 0,
        contributionPct: 0,
        isHolding: false,
      });
    }
    return symbolMap.get(sym);
  };

  sellOrders.forEach(s => {
    const d = s.date ? String(s.date).slice(0, 10) : '';
    if (startDate && d && d < startDate) return;
    const item = ensureSym(s.symbol);
    if (item) item.realizedPL += Number(s.profitLoss || 0);
  });

  (dividends || []).forEach(div => {
    if (div.type !== 'CASH') return;
    const d = div.date ? String(div.date).slice(0, 10) : '';
    if (startDate && d && d < startDate) return;
    const item = ensureSym(div.symbol);
    if (item) item.cashDiv += Number(div.netAmount || 0);
  });

  (portfolio || []).forEach(p => {
    if (!p.symbol || p.totalQty <= 0) return;
    const item = ensureSym(p.symbol);
    if (!item) return;
    item.isHolding = true;
    const curPrice = marketPrices[p.symbol]?.price || p.avgCost || 0;
    const mv = p.totalQty * curPrice;
    const cost = p.totalCost || (p.totalQty * (p.avgCost || 0));
    item.unrealizedPL += (mv - cost);
  });

  // Đảm bảo mã đã mua nhưng chưa bán cũng có mặt nếu cần
  buyOrders.forEach(b => ensureSym(b.symbol));

  const items = Array.from(symbolMap.values())
    .map(item => {
      const totalPL = Math.round(item.realizedPL + item.cashDiv + item.unrealizedPL);
      return {
        ...item,
        totalPL,
        contributionPct: parseFloat(((totalPL / denom) * 100).toFixed(2)),
      };
    })
    .filter(item => Math.abs(item.totalPL) > 0);

  const contributors = [...items]
    .filter(i => i.totalPL > 0)
    .sort((a, b) => b.totalPL - a.totalPL)
    .slice(0, 5);

  const detractors = [...items]
    .filter(i => i.totalPL < 0)
    .sort((a, b) => a.totalPL - b.totalPL)
    .slice(0, 5);

  // Gom đóng góp theo Nhóm ngành
  const sectorMap = new Map();
  items.forEach(item => {
    const sec = item.sector || 'Khác';
    if (!sectorMap.has(sec)) {
      sectorMap.set(sec, { sector: sec, totalPL: 0, contributionPct: 0, count: 0 });
    }
    const s = sectorMap.get(sec);
    s.totalPL += item.totalPL;
    s.count++;
  });

  const sectorAttribution = Array.from(sectorMap.values())
    .map(s => ({
      ...s,
      contributionPct: parseFloat(((s.totalPL / denom) * 100).toFixed(2)),
    }))
    .sort((a, b) => Math.abs(b.contributionPct) - Math.abs(a.contributionPct))
    .slice(0, 6);

  return { contributors, detractors, sectorAttribution };
}

/**
 * Tạo nhận xét định lượng tự động cho kỳ báo cáo.
 */
function buildAutoCommentary({
  twrPct,
  cagrPct,
  xirrPct,
  alphaPct,
  benchLabel,
  upsideCapture,
  downsideCapture,
  maxDD,
  benchMaxDD,
  winningMonths,
  totalMonths,
  sectorAttribution,
  contributors,
  top5Concentration,
  stockPct,
}) {
  const bullets = [];

  // 1. Hiệu suất & Kỹ năng chọn thời điểm giải ngân
  const perfVerb = alphaPct >= 0 ? 'vượt trội' : 'thấp hơn';
  let timingClause = '';
  if (xirrPct != null && Number.isFinite(cagrPct)) {
    const diff = parseFloat((xirrPct - cagrPct).toFixed(1));
    if (diff >= 1.0) {
      timingClause = ` XIRR đạt ${xirrPct > 0 ? '+' : ''}${xirrPct}%/năm cao hơn CAGR TWR (${cagrPct > 0 ? '+' : ''}${cagrPct}%), cho thấy thời điểm giải ngân bổ sung hiệu quả.`;
    } else if (diff <= -1.0) {
      timingClause = ` XIRR (${xirrPct > 0 ? '+' : ''}${xirrPct}%/năm) thấp hơn CAGR TWR (${cagrPct > 0 ? '+' : ''}${cagrPct}%), gợi ý nên tránh mua đuổi mạnh sau nhịp tăng nóng.`;
    }
  }
  bullets.push({
    title: alphaPct >= 0 ? 'Hiệu suất vượt trội thị trường' : 'Hiệu suất cần cải thiện so với thị trường',
    text: `Danh mục đạt ${twrPct >= 0 ? '+' : ''}${twrPct}% (TWR), ${perfVerb} ${benchLabel} ${alphaPct >= 0 ? '+' : ''}${alphaPct}% với tỷ lệ thắng ${winningMonths}/${totalMonths} tháng.${timingClause}`,
    tone: alphaPct >= 0 ? 'positive' : 'warning',
  });

  // 2. Chất lượng phòng thủ & Quản trị sụt giảm
  const betterDD = Math.abs(maxDD) <= Math.abs(benchMaxDD);
  bullets.push({
    title: betterDD ? 'Khả năng phòng thủ tốt khi thị trường điều chỉnh' : 'Biến động sụt giảm sâu hơn thị trường',
    text: `Tỷ lệ Upside / Downside Capture đạt ${upsideCapture}% / ${downsideCapture}% và Max Drawdown (${maxDD}%) ${betterDD ? 'thấp hơn' : 'sâu hơn'} mức sụt giảm của ${benchLabel} (${benchMaxDD}%).`,
    tone: betterDD ? 'positive' : 'neutral',
  });

  // 3. Động lực chính & Mức độ tập trung
  const topSector = sectorAttribution?.[0];
  const topStocks = (contributors || []).slice(0, 2).map(c => c.symbol).join(', ');
  const concNote = top5Concentration >= 80
    ? `mức tập trung Top 5 đang ở ngưỡng cao (${top5Concentration}% giá trị cổ phiếu)`
    : `phân bổ Top 5 cân bằng (${top5Concentration}% giá trị cổ phiếu)`;
  bullets.push({
    title: 'Động lực sinh lời & Cấu trúc danh mục',
    text: `${topSector ? `Nhóm ${topSector.sector} (${topSector.contributionPct >= 0 ? '+' : ''}${topSector.contributionPct}%)` : 'Các vị thế dẫn dắt'}${topStocks ? ` cùng ${topStocks}` : ''} là động lực chính; tỷ trọng cổ phiếu hiện tại ${stockPct}% NAV và ${concNote}.`,
    tone: 'neutral',
  });

  return bullets;
}

/**
 * Động cơ tổng hợp Báo Cáo Hiệu Quả Danh Mục Đầu Tư (Factsheet Style).
 */
export function computePerformanceReport({
  buyOrders = [],
  sellOrders = [],
  dividends = [],
  portfolio = [],
  marketPrices = {},
  fundamentalsMap = {},
  cashBalance = 0,
  vnindexData = null,
  vn30Data = null,
  symbolCandlesMap = {},
  period = 'ALL', // 'YTD' | '1Y' | 'ALL'
  activeBenchmark = 'VNINDEX', // 'VNINDEX' | 'VN30'
} = {}) {
  const benchLabel = activeBenchmark === 'VN30' ? 'VN30' : 'VN-Index';

  // 1. Tính chuỗi chính cho kỳ đang chọn
  const mainComp = computeBenchmarkComparison({
    buyOrders,
    sellOrders,
    dividends,
    portfolio,
    marketPrices,
    fundamentalsMap,
    vnindexData,
    vn30Data,
    symbolCandlesMap,
    activeBenchmark,
    timeframe: period,
  });

  // 2. Tính chuỗi Toàn thời gian (ALL) cho Monthly Heatmap & CAGR
  const allComp = period === 'ALL'
    ? mainComp
    : computeBenchmarkComparison({
        buyOrders,
        sellOrders,
        dividends,
        portfolio,
        marketPrices,
        fundamentalsMap,
        vnindexData,
        vn30Data,
        symbolCandlesMap,
        activeBenchmark,
        timeframe: 'ALL',
      });

  // 3. Chuỗi chuẩn hóa cơ sở 100 triệu (NAV Index) & Drawdown
  const navSeries = (mainComp.timeline || []).map(pt => {
    const benchRet = (activeBenchmark === 'VN30' && pt.vn30Return != null) ? pt.vn30Return : (pt.vnindexReturn || 0);
    const benchDD = (activeBenchmark === 'VN30' && pt.vn30Drawdown != null) ? pt.vn30Drawdown : (pt.benchmarkDrawdown || 0);
    return {
      date: pt.date,
      dateLabel: pt.dateLabel,
      portIndex: parseFloat((100 + (pt.portfolioReturn || 0)).toFixed(2)),
      benchIndex: parseFloat((100 + benchRet).toFixed(2)),
      vniIndex: parseFloat((100 + (pt.vnindexReturn || 0)).toFixed(2)),
      vn30Index: pt.vn30Return != null ? parseFloat((100 + pt.vn30Return).toFixed(2)) : null,
      portReturn: pt.portfolioReturn || 0,
      benchReturn: benchRet,
      portDrawdown: pt.portfolioDrawdown || 0,
      benchDrawdown: benchDD,
    };
  });

  // 4. Tính CAGR cho kỳ đang chọn & Toàn thời gian
  const calcCagr = (retPct, startDateStr) => {
    const startMs = toDateMs(startDateStr);
    const days = Number.isFinite(startMs) ? Math.max(1, (Date.now() - startMs) / MS_PER_DAY) : 365;
    const years = Math.max(days / 365, 1 / 12);
    const factor = 1 + retPct / 100;
    if (factor <= 0) return -100;
    if (years >= 1) {
      return parseFloat(((Math.pow(factor, 1 / years) - 1) * 100).toFixed(2));
    }
    return parseFloat(retPct.toFixed(2));
  };

  const twrPct = mainComp.summary?.portfolioReturn ?? 0;
  const benchPct = mainComp.summary?.benchmarkReturn ?? 0;
  const alphaPct = parseFloat((twrPct - benchPct).toFixed(2));
  const cagrPct = calcCagr(twrPct, mainComp.summary?.startDate);
  const allCagrPort = calcCagr(allComp.summary?.portfolioReturn ?? 0, allComp.summary?.startDate);
  const allCagrVni = calcCagr(allComp.summary?.vnindexReturn ?? 0, allComp.summary?.startDate);
  const allCagrVn30 = allComp.summary?.vn30Return != null
    ? calcCagr(allComp.summary.vn30Return, allComp.summary?.startDate)
    : null;

  // 5. Tính XIRR
  const totalMarketValue = (portfolio || []).reduce((sum, p) => {
    const curP = marketPrices[p.symbol]?.price || p.avgCost || 0;
    return sum + (p.totalQty * curP);
  }, 0);
  const cashflows = buildPortfolioCashflows({
    buyOrders,
    sellOrders,
    dividends,
    totalMarketValue,
    startDate: period === 'ALL' ? '' : (mainComp.summary?.startDate || ''),
  });
  const xirrPct = computeXIRR(cashflows);

  // 6. Drawdown, Recovery & Capture Ratio
  const drawdownStats = computeDrawdownStats(mainComp.timeline, activeBenchmark);
  const riskStats = computeCaptureAndRiskStats(
    mainComp.timeline,
    activeBenchmark,
    cagrPct,
    drawdownStats.maxDD
  );

  // 7. Trailing Performance Table (1M, 3M, 6M, YTD, 1Y, CAGR, ALL)
  const horizons = ['1M', '3M', '6M', 'YTD', '1Y'];
  const trailingMap = {};
  horizons.forEach(tf => {
    const res = tf === period
      ? mainComp
      : computeBenchmarkComparison({
          buyOrders,
          sellOrders,
          dividends,
          portfolio,
          marketPrices,
          fundamentalsMap,
          vnindexData,
          vn30Data,
          symbolCandlesMap,
          activeBenchmark,
          timeframe: tf,
        });
    trailingMap[tf] = {
      port: res.summary?.portfolioReturn ?? 0,
      vni: res.summary?.vnindexReturn ?? 0,
      vn30: res.summary?.vn30Return ?? null,
    };
  });
  trailingMap.CAGR = {
    port: allCagrPort,
    vni: allCagrVni,
    vn30: allCagrVn30,
  };
  trailingMap.ALL = {
    port: allComp.summary?.portfolioReturn ?? 0,
    vni: allComp.summary?.vnindexReturn ?? 0,
    vn30: allComp.summary?.vn30Return ?? null,
  };

  // 8. Monthly Heatmap (từ chuỗi ALL)
  const heatmap = computeMonthlyHeatmap(allComp.timeline, activeBenchmark);

  // 9. Attribution (theo kỳ đang chọn)
  const holdingCost = computeTotalHoldingCost(buyOrders, sellOrders);
  const capitalInfo = computePortfolioCapitalMetrics({
    buyOrders,
    sellOrders,
    dividends,
    startDate: period === 'ALL' ? '' : (mainComp.summary?.startDate || ''),
    holdingCost,
  });
  const effectiveCapital = capitalInfo.peakNetCapital > 0 ? capitalInfo.peakNetCapital : Math.max(1, holdingCost);
  const attribution = computeAttribution({
    buyOrders,
    sellOrders,
    dividends,
    portfolio,
    marketPrices,
    fundamentalsMap,
    startDate: period === 'ALL' ? '' : (mainComp.summary?.startDate || ''),
    effectiveCapital,
  });

  // 10. Cấu trúc & Đặc tính định giá danh mục (tái sử dụng portfolioXRay)
  const xray = computePortfolioFundamentalXRay({
    portfolio,
    marketPrices,
    fundamentalsMap,
  });

  const totalNav = Math.max(0, totalMarketValue + (Number(cashBalance) || 0));
  const stockPct = totalNav > 0 ? parseFloat(((totalMarketValue / totalNav) * 100).toFixed(1)) : 0;
  const cashPct = totalNav > 0 ? parseFloat((((Number(cashBalance) || 0) / totalNav) * 100).toFixed(1)) : 0;

  const holdingsSnapshot = (portfolio || [])
    .filter(p => p.symbol && p.totalQty > 0)
    .map(p => {
      const sym = p.symbol.toUpperCase();
      const f = fundamentalsMap[sym] || {};
      const curPrice = marketPrices[sym]?.price || p.avgCost || 0;
      const marketValue = Math.round(p.totalQty * curPrice);
      const cost = p.totalCost || (p.totalQty * (p.avgCost || 0));
      const plPct = cost > 0 ? parseFloat((((marketValue - cost) / cost) * 100).toFixed(1)) : 0;
      const weightPct = totalMarketValue > 0 ? parseFloat(((marketValue / totalMarketValue) * 100).toFixed(1)) : 0;
      return {
        symbol: sym,
        sector: f.sector || f.industry || 'Khác',
        weightPct,
        plPct,
        pe: Number.isFinite(Number(f.valuation?.pe)) && Number(f.valuation?.pe) > 0 ? parseFloat(Number(f.valuation.pe).toFixed(1)) : null,
        roe: Number.isFinite(Number(f.profitability?.roe)) ? parseFloat(Number(f.profitability.roe).toFixed(1)) : null,
        marketValue,
      };
    })
    .sort((a, b) => b.weightPct - a.weightPct);

  const topHoldings = holdingsSnapshot.slice(0, 5);
  const top5Concentration = parseFloat(topHoldings.reduce((s, h) => s + h.weightPct, 0).toFixed(1));

  // 11. Tự động tổng hợp nhận xét
  const commentary = buildAutoCommentary({
    twrPct,
    cagrPct,
    xirrPct,
    alphaPct,
    benchLabel,
    upsideCapture: riskStats.upsideCapture,
    downsideCapture: riskStats.downsideCapture,
    maxDD: drawdownStats.maxDD,
    benchMaxDD: drawdownStats.benchMaxDD,
    winningMonths: heatmap.winningMonths,
    totalMonths: heatmap.totalMonths,
    sectorAttribution: attribution.sectorAttribution,
    contributors: attribution.contributors,
    top5Concentration,
    stockPct,
  });

  return {
    meta: {
      period,
      activeBenchmark,
      benchLabel,
      startDate: mainComp.summary?.startDate || '',
      endDate: mainComp.summary?.endDate || new Date().toISOString().slice(0, 10),
      hasVn30: mainComp.summary?.hasVn30 || false,
      hasRealSymbolPath: mainComp.summary?.hasRealSymbolPath || false,
    },
    kpis: {
      twrPct,
      benchPct,
      alphaPct,
      cagrPct,
      xirrPct,
      growthOf100: parseFloat((100 + twrPct).toFixed(1)),
      sharpe: riskStats.sharpe,
      calmar: riskStats.calmar,
      maxDD: drawdownStats.maxDD,
      benchMaxDD: drawdownStats.benchMaxDD,
      recoveryDays: drawdownStats.recoveryDays,
      isRecovered: drawdownStats.isRecovered,
      beta: mainComp.summary?.portfolioBeta ?? 1.0,
      portVolatility: riskStats.portVolatility,
      benchVolatility: riskStats.benchVolatility,
      informationRatio: mainComp.summary?.informationRatio ?? 0,
      trackingError: mainComp.summary?.trackingError ?? 0,
      upsideCapture: riskStats.upsideCapture,
      downsideCapture: riskStats.downsideCapture,
    },
    navSeries,
    trailing: trailingMap,
    heatmap,
    attribution,
    snapshot: {
      totalNav,
      totalMarketValue,
      cashBalance: Number(cashBalance) || 0,
      stockPct,
      cashPct,
      holdingsCount: holdingsSnapshot.length,
      topHoldings,
      top5Concentration,
      valuation: {
        portPE: xray?.portfolio?.pe ?? null,
        benchPE: xray?.benchmark?.pe ?? 12.5,
        portPB: xray?.portfolio?.pb ?? null,
        benchPB: xray?.benchmark?.pb ?? 1.75,
        portROE: xray?.portfolio?.roe ?? null,
        benchROE: xray?.benchmark?.roe ?? 14.0,
      },
    },
    commentary,
  };
}
