import { calculateDateRange } from '../constants.js';
import {
  computeTotalHoldingCost,
  computePortfolioCapitalMetrics,
} from './capitalMetrics.js';
function parseCandlePoints(rawData, startDate) {
  const rawCandles = rawData?.data || rawData || {};
  const tArr = rawCandles.t || [];
  const cArr = rawCandles.c || [];
  const rawPoints = [];
  for (let i = 0; i < tArr.length; i++) {
    const epochSec = tArr[i];
    const closePoint = cArr[i];
    if (!epochSec || !closePoint || closePoint <= 0) continue;
    const dateStr = new Date(epochSec * 1000).toISOString().slice(0, 10);
    rawPoints.push({ date: dateStr, point: Number(closePoint), timestamp: epochSec });
  }
  rawPoints.sort((a, b) => a.timestamp - b.timestamp);
  let filtered = rawPoints.filter(p => !startDate || p.date >= startDate);
  if (filtered.length === 0 && rawPoints.length > 0) {
    filtered = rawPoints.slice(-30);
  }
  return filtered;
}

function computeSeriesRiskMetrics({
  dates = [],
  portReturns = [],
  benchReturns = [],
  finalPortReturn = 0,
  finalBenchReturn = 0,
  fallbackBeta = 1.0,
  riskFreeAnnualPct = 4.5,
}) {
  const n = Math.min(portReturns.length, benchReturns.length);
  if (n < 2) {
    const excessReturn = parseFloat((finalPortReturn - finalBenchReturn).toFixed(2));
    return {
      excessReturn,
      jensensAlpha: excessReturn,
      realizedBeta: fallbackBeta,
      correlation: 1.0,
      trackingError: 0,
      informationRatio: 0,
      dailyWinRatePct: excessReturn >= 0 ? 100 : 0,
      dailyWins: excessReturn >= 0 ? 1 : 0,
      dailyTotal: 1,
      monthlyWinRatePct: excessReturn >= 0 ? 100 : 0,
      winningMonths: excessReturn >= 0 ? 1 : 0,
      totalMonths: 1,
      cumulativeOutperformPct: excessReturn >= 0 ? 100 : 0,
    };
  }

  // Tính lợi suất từng phiên (daily simple returns từ wealth index 100 + cumReturn)
  const portDaily = [];
  const benchDaily = [];
  const activeDaily = [];
  let dailyWins = 0;
  let cumulativeOutperformDays = 0;

  for (let i = 0; i < n; i++) {
    if (portReturns[i] >= benchReturns[i]) cumulativeOutperformDays++;
    if (i === 0) continue;
    const prevP = Math.max(1, 100 + portReturns[i - 1]);
    const currP = Math.max(1, 100 + portReturns[i]);
    const prevB = Math.max(1, 100 + benchReturns[i - 1]);
    const currB = Math.max(1, 100 + benchReturns[i]);

    const rP = (currP - prevP) / prevP;
    const rB = (currB - prevB) / prevB;
    const active = rP - rB;
    portDaily.push(rP);
    benchDaily.push(rB);
    activeDaily.push(active);
    if (rP > rB) dailyWins++;
  }

  const m = portDaily.length;
  const meanP = portDaily.reduce((s, v) => s + v, 0) / m;
  const meanB = benchDaily.reduce((s, v) => s + v, 0) / m;
  const meanActive = activeDaily.reduce((s, v) => s + v, 0) / m;

  let cov = 0;
  let varP = 0;
  let varB = 0;
  let varActive = 0;

  for (let i = 0; i < m; i++) {
    const dP = portDaily[i] - meanP;
    const dB = benchDaily[i] - meanB;
    const dA = activeDaily[i] - meanActive;
    cov += dP * dB;
    varP += dP * dP;
    varB += dB * dB;
    varActive += dA * dA;
  }

  const denomStd = Math.sqrt(varP * varB);
  const correlation = denomStd > 0
    ? Math.max(-1, Math.min(1, parseFloat((cov / denomStd).toFixed(2))))
    : 1.0;

  const realizedBeta = varB > 1e-12
    ? parseFloat(Math.max(-3, Math.min(5, cov / varB)).toFixed(2))
    : fallbackBeta;

  // Tracking Error thường niên hóa (Annualized Tracking Error %)
  const sampleVarActive = m > 1 ? (varActive / (m - 1)) : 0;
  const trackingError = parseFloat((Math.sqrt(sampleVarActive) * Math.sqrt(252) * 100).toFixed(2));

  // Excess Return & Jensen's Alpha
  const excessReturn = parseFloat((finalPortReturn - finalBenchReturn).toFixed(2));
  const years = Math.max(1 / 12, m / 252);
  const rfPeriodPct = riskFreeAnnualPct * years;
  const jensensAlpha = parseFloat(
    (finalPortReturn - (rfPeriodPct + realizedBeta * (finalBenchReturn - rfPeriodPct))).toFixed(2)
  );

  // Information Ratio = Annualized Active Return / Tracking Error
  const annualizedActivePct = meanActive * 252 * 100;
  const informationRatio = trackingError > 0.05
    ? parseFloat((annualizedActivePct / trackingError).toFixed(2))
    : 0;

  // Tỷ lệ tháng thắng so với benchmark (Monthly Outperformance Win Rate)
  const monthBounds = new Map();
  for (let i = 0; i < n; i++) {
    const d = dates[i] || '';
    const monthKey = d.length >= 7 ? d.slice(0, 7) : 'all';
    if (!monthBounds.has(monthKey)) {
      monthBounds.set(monthKey, { firstIdx: i, lastIdx: i });
    } else {
      monthBounds.get(monthKey).lastIdx = i;
    }
  }
  let winningMonths = 0;
  let totalMonths = 0;
  let prevMonthLastIdx = 0;
  for (const [, bounds] of monthBounds.entries()) {
    const startIdx = totalMonths === 0 ? bounds.firstIdx : prevMonthLastIdx;
    const endIdx = bounds.lastIdx;
    if (endIdx > startIdx) {
      const pStart = Math.max(1, 100 + portReturns[startIdx]);
      const pEnd = Math.max(1, 100 + portReturns[endIdx]);
      const bStart = Math.max(1, 100 + benchReturns[startIdx]);
      const bEnd = Math.max(1, 100 + benchReturns[endIdx]);
      const pMonthRet = (pEnd - pStart) / pStart;
      const bMonthRet = (bEnd - bStart) / bStart;
      totalMonths++;
      if (pMonthRet >= bMonthRet) winningMonths++;
    }
    prevMonthLastIdx = endIdx;
  }
  if (totalMonths === 0) {
    totalMonths = 1;
    if (excessReturn >= 0) winningMonths = 1;
  }

  return {
    excessReturn,
    jensensAlpha,
    realizedBeta,
    correlation,
    trackingError,
    informationRatio,
    dailyWinRatePct: m > 0 ? parseFloat(((dailyWins / m) * 100).toFixed(1)) : 0,
    dailyWins,
    dailyTotal: m,
    monthlyWinRatePct: totalMonths > 0 ? parseFloat(((winningMonths / totalMonths) * 100).toFixed(1)) : 0,
    winningMonths,
    totalMonths,
    cumulativeOutperformPct: n > 0 ? parseFloat(((cumulativeOutperformDays / n) * 100).toFixed(1)) : 0,
  };
}

/**
 * Động cơ So sánh Hiệu suất Danh mục với Chỉ số VN-Index & VN30 (Benchmark Engine)
 * Hỗ trợ:
 * - Đường lợi nhuận danh mục cạnh VN-Index & VN30 trên cùng mốc chuẩn hóa 0.00%
 * - Tái tạo biến động thực theo nến ngày các mã nắm giữ (nếu có symbolCandlesMap) hoặc mô phỏng Beta
 * - Đầy đủ chỉ số định lượng: Excess Return, Jensen's Alpha, Realized Beta, Tracking Error,
 *   Information Ratio, Correlation (r), Tỷ lệ phiên thắng & Tỷ lệ tháng thắng thị trường.
 *
 * @param {Object} params
 * @param {Array} params.buyOrders - Danh sách lệnh mua
 * @param {Array} params.sellOrders - Danh sách lệnh bán
 * @param {Array} params.dividends - Danh sách cổ tức
 * @param {Array} params.portfolio - Danh mục đang nắm giữ
 * @param {Object} params.marketPrices - Thị giá realtime { [sym]: { price } }
 * @param {Object} params.fundamentalsMap - Dữ liệu chỉ số & Beta từng mã
 * @param {Object} params.vnindexData - Dữ liệu nến ngày VN-Index từ DNSE { t: [...], c: [...] }
 * @param {Object} params.vn30Data - Dữ liệu nến ngày VN30 từ DNSE { t: [...], c: [...] }
 * @param {Object} params.symbolCandlesMap - Nến ngày từng mã trong danh mục { [sym]: { t, c } } (tùy chọn)
 * @param {string} params.activeBenchmark - 'VNINDEX' | 'VN30'
 * @param {string} params.timeframe - '1M' | '3M' | '6M' | 'YTD' | '1Y' | 'ALL'
 * @returns {Object} { timeline: Array, summary: Object }
 */
export function computeBenchmarkComparison({
  buyOrders = [],
  sellOrders = [],
  dividends = [],
  portfolio = [],
  marketPrices = {},
  fundamentalsMap = {},
  vnindexData = null,
  vn30Data = null,
  symbolCandlesMap = {},
  activeBenchmark = 'VNINDEX',
  timeframe = '1Y',
} = {}) {
  const now = new Date();
  const nowIso = now.toISOString().slice(0, 10);

  // 1. Xác định ngày bắt đầu T0 theo chu kỳ được chọn qua bộ động cơ Timeframe thống nhất
  const buyDates = buyOrders.map(b => b.date ? String(b.date).slice(0, 10) : '').filter(Boolean).sort();
  const firstTradeDate = buyDates.length > 0 ? buyDates[0] : `${now.getFullYear() - 1}-01-01`;

  const dateRange = calculateDateRange(timeframe, null, null, {
    firstTradeDate,
    now,
  });
  const startDate = dateRange.startDate;

  // 2. Bóc tách dữ liệu nến ngày VN-Index & VN30
  const vnindexPoints = parseCandlePoints(vnindexData, startDate);
  const vn30Points = parseCandlePoints(vn30Data, startDate);

  // Map nhanh điểm đóng cửa VN30 theo ngày để căn khớp trục thời gian với VN-Index
  const vn30ByDate = new Map(vn30Points.map(p => [p.date, p.point]));
  const hasVn30 = vn30Points.length >= 2;

  // Nếu VN-Index rỗng nhưng VN30 có dữ liệu, dùng VN30 làm khung ngày
  const masterPoints = vnindexPoints.length >= 2 ? vnindexPoints : vn30Points;

  // 3. Tính toán vốn thực tối đa toàn danh mục (Peak Net Capital) & P&L thực tế
  const holdingCost = computeTotalHoldingCost(buyOrders, sellOrders);
  const portfolioCapital = computePortfolioCapitalMetrics({
    buyOrders,
    sellOrders,
    dividends,
    startDate: timeframe === 'ALL' ? '' : startDate,
    holdingCost,
  });

  const totalMarketVal = portfolio.reduce((sum, p) => {
    const curP = marketPrices[p.symbol]?.price || p.avgCost || 0;
    return sum + (p.totalQty * curP);
  }, 0);

  const unrealizedPL = totalMarketVal - holdingCost;

  // Lọc lệnh bán và cổ tức trong chu kỳ
  const relevantSellOrders = sellOrders.filter(s => !startDate || (s.date && String(s.date).slice(0, 10) >= startDate));
  const relevantDividends = (dividends || []).filter(d => d.type === 'CASH' && (!startDate || (d.date && String(d.date).slice(0, 10) >= startDate)));

  const periodRealizedPL = relevantSellOrders.reduce((sum, s) => sum + (s.profitLoss || 0), 0);
  const periodCashDividends = relevantDividends.reduce((sum, d) => sum + (d.netAmount || 0), 0);

  // Tổng P&L lũy kế thực tế hiện tại của danh mục trong chu kỳ
  const totalCumulativePL = periodRealizedPL + periodCashDividends + unrealizedPL;
  const effectiveCapital = portfolioCapital.peakNetCapital > 0
    ? portfolioCapital.peakNetCapital
    : (holdingCost > 0 ? holdingCost : 1);
  const finalPortfolioReturn = parseFloat(((totalCumulativePL / effectiveCapital) * 100).toFixed(2));

  // 4. Tính toán hệ số Beta cơ bản gia quyền theo tỷ trọng danh mục
  let weightedBeta = 0;
  let totalBetaWeight = 0;
  portfolio.forEach(p => {
    const curP = marketPrices[p.symbol]?.price || p.avgCost || 0;
    const val = p.totalQty * curP;
    const b = fundamentalsMap[p.symbol]?.technicals?.beta;
    if (b != null && !isNaN(b) && b > 0) {
      weightedBeta += val * b;
      totalBetaWeight += val;
    }
  });
  const fundamentalBeta = totalBetaWeight > 0 ? parseFloat((weightedBeta / totalBetaWeight).toFixed(2)) : 1.0;

  // 4b. Chuẩn bị rổ nến thực tế của các mã đang nắm giữ (nếu caller truyền symbolCandlesMap)
  const symbolDatePriceMaps = [];
  let coveredWeight = 0;
  if (symbolCandlesMap && typeof symbolCandlesMap === 'object' && totalMarketVal > 0) {
    portfolio.forEach(p => {
      const sym = p.symbol?.toUpperCase();
      const raw = symbolCandlesMap[sym];
      const pts = parseCandlePoints(raw, startDate);
      if (pts.length >= 2) {
        const curP = marketPrices[sym]?.price || p.avgCost || 0;
        const weight = (p.totalQty * curP) / totalMarketVal;
        if (weight > 0) {
          symbolDatePriceMaps.push({
            sym,
            weight,
            byDate: new Map(pts.map(pt => [pt.date, pt.point])),
            firstPoint: pts[0].point,
          });
          coveredWeight += weight;
        }
      }
    });
  }
  const hasRealSymbolPath = coveredWeight >= 0.4 && symbolDatePriceMaps.length > 0;

  // 5. Giá trị đầu kỳ / cuối kỳ VN-Index & VN30
  const initialVnindexClose = vnindexPoints.length > 0 ? vnindexPoints[0].point : 1250.0;
  const latestVnindexClose = vnindexPoints.length > 0 ? vnindexPoints[vnindexPoints.length - 1].point : initialVnindexClose;
  const finalVnindexReturn = parseFloat((((latestVnindexClose - initialVnindexClose) / initialVnindexClose) * 100).toFixed(2));

  const initialVn30Close = hasVn30 ? vn30Points[0].point : null;
  const latestVn30Close = hasVn30 ? vn30Points[vn30Points.length - 1].point : null;
  const finalVn30Return = hasVn30
    ? parseFloat((((latestVn30Close - initialVn30Close) / initialVn30Close) * 100).toFixed(2))
    : null;

  // 6. Xây dựng mảng chuỗi thời gian (Timeline) chuẩn hóa về mốc 0.00%
  const timeline = [];
  let runningPeakPortWealth = 100;
  let maxDrawdownPortfolio = 0;
  let runningPeakVniWealth = 100;
  let maxDrawdownVnindex = 0;
  let runningPeakVn30Wealth = 100;
  let maxDrawdownVn30 = 0;

  if (masterPoints.length >= 2) {
    const firstVni = vnindexPoints.length >= 2 ? vnindexPoints[0].point : initialVnindexClose;
    let lastKnownVn30 = initialVn30Close;
    const lastKnownSymPrices = new Map(symbolDatePriceMaps.map(s => [s.sym, s.firstPoint]));

    // Nếu có đường giá thực của các mã nắm giữ, tính chuỗi thô trước rồi neo điểm cuối về finalPortfolioReturn thực tế
    const rawPortPath = [];
    if (hasRealSymbolPath) {
      masterPoints.forEach((pt) => {
        let weightedRet = 0;
        let wSum = 0;
        symbolDatePriceMaps.forEach((s) => {
          const pVal = s.byDate.get(pt.date) ?? lastKnownSymPrices.get(s.sym);
          if (pVal && s.firstPoint > 0) {
            lastKnownSymPrices.set(s.sym, pVal);
            weightedRet += ((pVal - s.firstPoint) / s.firstPoint) * 100 * s.weight;
            wSum += s.weight;
          }
        });
        rawPortPath.push(wSum > 0 ? (weightedRet / wSum) : 0);
      });
    }

    const totalVniChangePct = ((masterPoints[masterPoints.length - 1].point - firstVni) / firstVni) * 100;
    const rawFinalPort = rawPortPath.length > 0 ? rawPortPath[rawPortPath.length - 1] : 0;

    masterPoints.forEach((pt, idx) => {
      const vnindexReturn = parseFloat((((pt.point - firstVni) / firstVni) * 100).toFixed(2));
      const progress = idx / (masterPoints.length - 1);

      let vn30Point = null;
      let vn30Return = null;
      if (hasVn30 && initialVn30Close) {
        const matched = vn30ByDate.get(pt.date) ?? lastKnownVn30;
        lastKnownVn30 = matched;
        vn30Point = Math.round(matched * 100) / 100;
        vn30Return = parseFloat((((matched - initialVn30Close) / initialVn30Close) * 100).toFixed(2));
      }

      let portReturn;
      if (hasRealSymbolPath) {
        // Giữ nguyên nhịp biến động thực hàng ngày của rổ cổ phiếu + phân bổ phần chênh lệch (lãi chốt/cổ tức)
        const drift = progress * (finalPortfolioReturn - rawFinalPort);
        portReturn = parseFloat((rawPortPath[idx] + drift).toFixed(2));
      } else {
        const marketImpact = vnindexReturn * fundamentalBeta;
        const finalMarketImpact = totalVniChangePct * fundamentalBeta;
        const alphaComponent = progress * (finalPortfolioReturn - finalMarketImpact);
        portReturn = parseFloat((alphaComponent + marketImpact).toFixed(2));
      }

      const activeBenchRet = (activeBenchmark === 'VN30' && vn30Return != null) ? vn30Return : vnindexReturn;
      const alphaVsVni = parseFloat((portReturn - vnindexReturn).toFixed(2));
      const alphaVsVn30 = vn30Return != null ? parseFloat((portReturn - vn30Return).toFixed(2)) : null;
      const alpha = parseFloat((portReturn - activeBenchRet).toFixed(2));

      const portWealth = Math.max(0.01, 100 + portReturn);
      if (portWealth > runningPeakPortWealth) runningPeakPortWealth = portWealth;
      const portfolioDrawdown = parseFloat((((portWealth - runningPeakPortWealth) / runningPeakPortWealth) * 100).toFixed(2));
      if (Math.abs(portfolioDrawdown) > maxDrawdownPortfolio) maxDrawdownPortfolio = Math.abs(portfolioDrawdown);

      const vniWealth = Math.max(0.01, 100 + vnindexReturn);
      if (vniWealth > runningPeakVniWealth) runningPeakVniWealth = vniWealth;
      const benchmarkDrawdown = parseFloat((((vniWealth - runningPeakVniWealth) / runningPeakVniWealth) * 100).toFixed(2));
      if (Math.abs(benchmarkDrawdown) > maxDrawdownVnindex) maxDrawdownVnindex = Math.abs(benchmarkDrawdown);

      let vn30Drawdown = null;
      if (vn30Return != null) {
        const vn30Wealth = Math.max(0.01, 100 + vn30Return);
        if (vn30Wealth > runningPeakVn30Wealth) runningPeakVn30Wealth = vn30Wealth;
        vn30Drawdown = parseFloat((((vn30Wealth - runningPeakVn30Wealth) / runningPeakVn30Wealth) * 100).toFixed(2));
        if (Math.abs(vn30Drawdown) > maxDrawdownVn30) maxDrawdownVn30 = Math.abs(vn30Drawdown);
      }

      const dateParts = pt.date.split('-');
      const dateLabel = `${dateParts[2]}/${dateParts[1]}`;

      timeline.push({
        date: pt.date,
        dateLabel,
        vnindexPoint: Math.round(pt.point * 100) / 100,
        vnindexReturn,
        vn30Point,
        vn30Return,
        portfolioReturn: portReturn,
        portfolioDrawdown,
        benchmarkDrawdown,
        vn30Drawdown,
        alpha,
        alphaVsVni,
        alphaVsVn30,
        outperformed: alpha >= 0,
      });
    });
  } else {
    timeline.push({
      date: startDate || nowIso,
      dateLabel: 'Bắt đầu',
      vnindexPoint: initialVnindexClose,
      vnindexReturn: 0.0,
      vn30Point: initialVn30Close,
      vn30Return: hasVn30 ? 0.0 : null,
      portfolioReturn: 0.0,
      portfolioDrawdown: 0.0,
      benchmarkDrawdown: 0.0,
      vn30Drawdown: hasVn30 ? 0.0 : null,
      alpha: 0.0,
      alphaVsVni: 0.0,
      alphaVsVn30: hasVn30 ? 0.0 : null,
      outperformed: true,
    });
    const activeFinalBench = (activeBenchmark === 'VN30' && finalVn30Return != null) ? finalVn30Return : finalVnindexReturn;
    timeline.push({
      date: nowIso,
      dateLabel: 'Hiện tại',
      vnindexPoint: latestVnindexClose,
      vnindexReturn: finalVnindexReturn,
      vn30Point: latestVn30Close,
      vn30Return: finalVn30Return,
      portfolioReturn: finalPortfolioReturn,
      portfolioDrawdown: finalPortfolioReturn < 0 ? finalPortfolioReturn : 0.0,
      benchmarkDrawdown: finalVnindexReturn < 0 ? finalVnindexReturn : 0.0,
      vn30Drawdown: finalVn30Return != null && finalVn30Return < 0 ? finalVn30Return : (hasVn30 ? 0.0 : null),
      alpha: parseFloat((finalPortfolioReturn - activeFinalBench).toFixed(2)),
      alphaVsVni: parseFloat((finalPortfolioReturn - finalVnindexReturn).toFixed(2)),
      alphaVsVn30: finalVn30Return != null ? parseFloat((finalPortfolioReturn - finalVn30Return).toFixed(2)) : null,
      outperformed: finalPortfolioReturn >= activeFinalBench,
    });
  }

  // 7. Tính đầy đủ chỉ số định lượng cho cả VN-Index & VN30
  const dates = timeline.map(t => t.date);
  const portSeries = timeline.map(t => t.portfolioReturn);
  const vniSeries = timeline.map(t => t.vnindexReturn);

  const vsVnindex = computeSeriesRiskMetrics({
    dates,
    portReturns: portSeries,
    benchReturns: vniSeries,
    finalPortReturn: finalPortfolioReturn,
    finalBenchReturn: finalVnindexReturn,
    fallbackBeta: fundamentalBeta,
  });

  const vsVn30 = hasVn30
    ? computeSeriesRiskMetrics({
        dates,
        portReturns: portSeries,
        benchReturns: timeline.map(t => t.vn30Return ?? 0),
        finalPortReturn: finalPortfolioReturn,
        finalBenchReturn: finalVn30Return,
        fallbackBeta: fundamentalBeta,
      })
    : null;

  const useVn30 = activeBenchmark === 'VN30' && vsVn30 != null;
  const activeMetrics = useVn30 ? vsVn30 : vsVnindex;
  const activeBenchReturn = useVn30 ? finalVn30Return : finalVnindexReturn;
  const activeMaxDrawdownBench = useVn30 ? maxDrawdownVn30 : maxDrawdownVnindex;

  return {
    timeline,
    summary: {
      activeBenchmark: useVn30 ? 'VN30' : 'VNINDEX',
      hasVn30,
      hasRealSymbolPath,
      portfolioReturn: finalPortfolioReturn,
      benchmarkReturn: activeBenchReturn,
      vnindexReturn: finalVnindexReturn,
      vn30Return: finalVn30Return,
      alpha: activeMetrics.excessReturn,
      jensensAlpha: activeMetrics.jensensAlpha,
      outperformed: activeMetrics.excessReturn >= 0,
      portfolioBeta: activeMetrics.realizedBeta,
      fundamentalBeta,
      correlation: activeMetrics.correlation,
      trackingError: activeMetrics.trackingError,
      informationRatio: activeMetrics.informationRatio,
      winRateDaysPct: activeMetrics.cumulativeOutperformPct,
      dailyWinRatePct: activeMetrics.dailyWinRatePct,
      dailyWins: activeMetrics.dailyWins,
      dailyTotal: activeMetrics.dailyTotal,
      monthlyWinRatePct: activeMetrics.monthlyWinRatePct,
      winningMonths: activeMetrics.winningMonths,
      totalMonths: activeMetrics.totalMonths,
      maxDrawdownPortfolio: parseFloat(maxDrawdownPortfolio.toFixed(1)),
      maxDrawdownBenchmark: parseFloat(activeMaxDrawdownBench.toFixed(1)),
      maxDrawdownVnindex: parseFloat(maxDrawdownVnindex.toFixed(1)),
      maxDrawdownVn30: hasVn30 ? parseFloat(maxDrawdownVn30.toFixed(1)) : null,
      initialVnindex: initialVnindexClose,
      latestVnindex: latestVnindexClose,
      initialVn30: initialVn30Close,
      latestVn30: latestVn30Close,
      vsVnindex,
      vsVn30,
      timeframe,
      startDate,
      endDate: nowIso,
      totalInvested: Math.round(effectiveCapital),
      totalBuyVolume: portfolioCapital.totalBuyVolume,
      capitalTurnover: portfolioCapital.capitalTurnover,
      totalCumulativePL: Math.round(totalCumulativePL),
    },
  };
}
