/**
 * Động cơ phân tích nâng cao cho danh mục:
 * 1. Đối chiếu Danh mục với Chu kỳ Vĩ mô (Macro-to-Portfolio Alignment: 5 pha Regime & 10 ngành GICS)
 * 2. Radar Mùa Báo Cáo Tài Chính (Earnings Season Tracker: YoY/QoQ Doanh thu, LNST CĐ mẹ, Biên LN & CFO)
 */

const REAL_ESTATE_SYMBOLS = new Set([
  'VHM', 'VIC', 'VRE', 'NVL', 'KDH', 'NLG', 'DXG', 'DIG', 'PDR', 'CEO',
  'KBC', 'IDC', 'SZC', 'BCM', 'IJC', 'HDC', 'HDG', 'SCR', 'CRE', 'TCH',
  'AGG', 'NTL', 'SIP', 'LHG', 'PHR', 'GVR', 'DPR',
]);

const TECH_SYMBOLS = new Set(['FPT', 'CMG', 'ELC', 'ITD', 'CTR', 'VGI', 'FOX', 'SGT']);
const ENERGY_SYMBOLS = new Set(['GAS', 'PVS', 'PVD', 'BSR', 'PLX', 'OIL', 'PVT', 'PVC', 'PVB']);
const UTILITIES_SYMBOLS = new Set(['REE', 'POW', 'NT2', 'PC1', 'GEG', 'PPC', 'VSH', 'BWE', 'TDM', 'QTP', 'HND']);
const MATERIALS_SYMBOLS = new Set(['HPG', 'HSG', 'NKG', 'DGC', 'DPM', 'DCM', 'CSV', 'LAS', 'BMP', 'NTP', 'HT1', 'BCC', 'KSB', 'PTB', 'VCS']);
const HEALTHCARE_SYMBOLS = new Set(['DHG', 'IMP', 'DBD', 'TRA', 'DMC', 'TNH', 'AMV', 'JVC']);
const STAPLES_SYMBOLS = new Set(['VNM', 'MSN', 'SAB', 'QNS', 'MCH', 'DBC', 'BAF', 'ANV', 'VHC', 'IDI', 'PAN', 'LTG', 'SBT', 'KDC', 'HAG']);
const DISCRETIONARY_SYMBOLS = new Set(['MWG', 'PNJ', 'FRT', 'DGW', 'PET', 'MSH', 'TNG', 'VGT', 'STK', 'GIL', 'HAX', 'VEA', 'CSM', 'DRC']);

/**
 * Chuẩn hóa ngành từ TradingView / fundamentals_cache về đúng 1 trong 10 nhóm GICS trong macro_valuation.json
 */
export function normalizeToGicsGroup(symbol = '', rawSector = '', rawIndustry = '') {
  const sym = String(symbol || '').toUpperCase();
  const s = String(rawSector || '').toLowerCase();
  const ind = String(rawIndustry || '').toLowerCase();
  const combined = `${s} ${ind}`;

  // Ưu tiên phân loại chính xác cho các mã đặc thù VN (TradingView hay gộp BĐS vào Finance)
  if (REAL_ESTATE_SYMBOLS.has(sym) || /real estate|bất động sản|bđs|khu công nghiệp/.test(combined)) {
    return 'Real Estate';
  }
  if (TECH_SYMBOLS.has(sym) || /technology|software|công nghệ|viễn thông|telecom/.test(combined)) {
    return 'Information Technology';
  }
  if (ENERGY_SYMBOLS.has(sym) || /energy|oil|gas|dầu khí|năng lượng/.test(combined)) {
    return 'Energy';
  }
  if (UTILITIES_SYMBOLS.has(sym) || /utilities|điện|nước|tiện ích|power/.test(combined)) {
    return 'Utilities';
  }
  if (HEALTHCARE_SYMBOLS.has(sym) || /health|pharma|y tế|dược|sức khỏe/.test(combined)) {
    return 'Healthcare';
  }
  if (MATERIALS_SYMBOLS.has(sym) || /material|mineral|chemical|steel|thép|hóa chất|vật liệu|phân bón|xi măng/.test(combined)) {
    return 'Materials';
  }
  if (STAPLES_SYMBOLS.has(sym) || /consumer non-durable|staples|food|beverage|thực phẩm|đồ uống|thiết yếu|thủy sản|nông nghiệp/.test(combined)) {
    return 'Consumer Staples';
  }
  if (DISCRETIONARY_SYMBOLS.has(sym) || /consumer durable|retail|apparel|bán lẻ|dệt may|không thiết yếu|ô tô/.test(combined)) {
    return 'Consumer Discretionary';
  }
  if (/finance|bank|insurance|securities|tài chính|ngân hàng|chứng khoán|bảo hiểm/.test(combined)) {
    return 'Financials';
  }
  if (/industrial|transport|logistics|construction|manufacturing|công nghiệp|xây dựng|vận tải|cảng/.test(combined)) {
    return 'Industrials';
  }
  return 'Other';
}

/**
 * 1. ĐỐI CHIẾU DANH MỤC VỚI CHU KỲ VĨ MÔ (MACRO-TO-PORTFOLIO ALIGNMENT)
 */
export function computeMacroPortfolioAlignment({
  portfolio = [],
  marketPrices = {},
  fundamentalsMap = {},
  macroData = null,
} = {}) {
  const validHoldings = (portfolio || []).filter(p => p && p.symbol && p.totalQty > 0);
  const regime = macroData?.regime || null;
  const sectorRotation = Array.isArray(macroData?.sectorRotation) ? macroData.sectorRotation : [];

  const rotationByGics = new Map();
  sectorRotation.forEach((sec) => {
    if (sec?.gicsGroup) {
      rotationByGics.set(sec.gicsGroup, sec);
    }
  });

  let totalValue = 0;
  const valued = validHoldings.map(p => {
    const sym = p.symbol.toUpperCase();
    const price = Number(marketPrices[sym]?.price || p.avgCost || 0);
    const marketValue = Math.round(p.totalQty * price);
    totalValue += marketValue;
    return { ...p, symbol: sym, price, marketValue };
  });

  if (valued.length === 0 || totalValue <= 0) {
    return {
      hasData: false,
      regime,
      alignmentScore: 50,
      verdict: 'Chưa có cổ phiếu nắm giữ',
      verdictTier: 'neutral',
      tailwindWeightPct: 0,
      neutralWeightPct: 0,
      headwindWeightPct: 0,
      weightedMacroScore: 0,
      holdings: [],
      sectorBreakdown: [],
      missingTailwindSectors: sectorRotation.filter(s => s.actionTag === 'Overweight').slice(0, 3),
    };
  }

  let tailwindWeight = 0;
  let neutralWeight = 0;
  let headwindWeight = 0;
  let weightedScoreSum = 0;
  let scoredWeight = 0;

  const sectorAgg = new Map();

  const holdings = valued.map((item) => {
    const weightPct = parseFloat(((item.marketValue / totalValue) * 100).toFixed(2));
    const fund = fundamentalsMap[item.symbol] || {};
    const gicsGroup = normalizeToGicsGroup(
      item.symbol,
      fund.sector || fund.profile?.sector,
      fund.industry || fund.profile?.industry
    );
    const macroSec = rotationByGics.get(gicsGroup) || null;
    const netScore = macroSec ? Number(macroSec.netScore ?? 0) : 0;
    const actionTag = macroSec?.actionTag || 'Neutral';
    const actionLabel = macroSec?.action || 'TRUNG LẬP';

    let alignment = 'neutral';
    if (macroSec) {
      if (actionTag === 'Overweight' || actionTag === 'Accumulate' || netScore >= 0.5) {
        alignment = 'tailwind';
        tailwindWeight += weightPct;
      } else if (actionTag === 'Underweight' || netScore <= -0.5) {
        alignment = 'headwind';
        headwindWeight += weightPct;
      } else {
        alignment = 'neutral';
        neutralWeight += weightPct;
      }
      weightedScoreSum += netScore * weightPct;
      scoredWeight += weightPct;
    } else {
      neutralWeight += weightPct;
    }

    const sectorNameVi = macroSec?.name || (gicsGroup === 'Other' ? 'Chưa phân ngành GICS' : gicsGroup);
    if (!sectorAgg.has(gicsGroup)) {
      sectorAgg.set(gicsGroup, {
        gicsGroup,
        name: sectorNameVi,
        icon: macroSec?.icon || '📦',
        rank: macroSec?.rank ?? 99,
        netScore,
        actionTag,
        actionLabel,
        alignment,
        weightPct: 0,
        marketValue: 0,
        symbols: [],
      });
    }
    const agg = sectorAgg.get(gicsGroup);
    agg.weightPct = parseFloat((agg.weightPct + weightPct).toFixed(2));
    agg.marketValue += item.marketValue;
    agg.symbols.push(item.symbol);

    return {
      symbol: item.symbol,
      weightPct,
      marketValue: item.marketValue,
      gicsGroup,
      sectorName: sectorNameVi,
      sectorIcon: macroSec?.icon || '📦',
      macroRank: macroSec?.rank ?? null,
      netScore,
      actionTag,
      actionLabel,
      alignment,
    };
  }).sort((a, b) => b.weightPct - a.weightPct);

  const weightedMacroScore = scoredWeight > 0
    ? parseFloat((weightedScoreSum / scoredWeight).toFixed(2))
    : 0;

  // Quy đổi netScore [-3, +3] sang thang 0..100 (0 = 50 điểm)
  const alignmentScore = Math.max(
    0,
    Math.min(100, Math.round(50 + (weightedMacroScore / 3) * 50))
  );

  let verdict = 'Cân bằng trung tính';
  let verdictTier = 'neutral';
  if (alignmentScore >= 72 || tailwindWeight >= 65) {
    verdict = 'Rất thuận pha vĩ mô';
    verdictTier = 'excellent';
  } else if (alignmentScore >= 58 || (tailwindWeight >= 45 && headwindWeight <= 20)) {
    verdict = 'Tương thích tốt với chu kỳ';
    verdictTier = 'good';
  } else if (headwindWeight >= 35 || alignmentScore < 42) {
    verdict = 'Nhiều mã ngược pha — Nên cơ cấu';
    verdictTier = 'warning';
  }

  const sectorBreakdown = Array.from(sectorAgg.values()).sort((a, b) => b.weightPct - a.weightPct);
  const heldGics = new Set(sectorBreakdown.map(s => s.gicsGroup));
  const missingTailwindSectors = sectorRotation
    .filter(s => (s.actionTag === 'Overweight' || s.netScore >= 1.5) && !heldGics.has(s.gicsGroup))
    .sort((a, b) => (a.rank ?? 99) - (b.rank ?? 99))
    .slice(0, 4);

  return {
    hasData: true,
    regime,
    alignmentScore,
    verdict,
    verdictTier,
    tailwindWeightPct: parseFloat(tailwindWeight.toFixed(1)),
    neutralWeightPct: parseFloat(neutralWeight.toFixed(1)),
    headwindWeightPct: parseFloat(headwindWeight.toFixed(1)),
    weightedMacroScore,
    holdings,
    sectorBreakdown,
    missingTailwindSectors,
  };
}

/**
 * 2. RADAR MÙA BÁO CÁO TÀI CHÍNH (EARNINGS SEASON TRACKER)
 */
function parseQuarterKey(periodStr) {
  const m = /^(\d{4})-Q([1-4])$/i.exec(String(periodStr || '').trim());
  if (!m) return null;
  return { year: Number(m[1]), q: Number(m[2]), sortVal: Number(m[1]) * 10 + Number(m[2]) };
}

function calcGrowthPct(curr, prev) {
  if (curr == null || prev == null || !Number.isFinite(curr) || !Number.isFinite(prev)) return null;
  if (Math.abs(prev) < 1e-6) return null;
  return parseFloat((((curr - prev) / Math.abs(prev)) * 100).toFixed(1));
}

export function computeEarningsSeasonRadar({
  portfolio = [],
  watchlist = [],
  fundamentalsMap = {},
  financialsMap = {},
  includeWatchlist = false,
} = {}) {
  const heldSet = new Set((portfolio || []).filter(p => p && p.symbol && p.totalQty > 0).map(p => p.symbol.toUpperCase()));
  const symbolsSet = new Set(heldSet);
  if (includeWatchlist) {
    (watchlist || []).forEach(w => {
      if (w?.symbol) symbolsSet.add(w.symbol.toUpperCase());
    });
  }

  const items = [];
  for (const sym of symbolsSet) {
    const fin = financialsMap[sym];
    const fund = fundamentalsMap[sym] || {};
    const rawQuarters = Array.isArray(fin?.quarterly) ? fin.quarterly : [];

    const parsedQuarters = rawQuarters
      .map(q => ({ ...q, _parsed: parseQuarterKey(q.period) }))
      .filter(q => q._parsed !== null)
      .sort((a, b) => a._parsed.sortVal - b._parsed.sortVal);

    if (parsedQuarters.length === 0) {
      items.push({
        symbol: sym,
        isHolding: heldSet.has(sym),
        hasQuarterlyData: false,
        latestPeriod: '—',
        revenue: null,
        netIncome: null,
        revenueYoY: null,
        revenueQoQ: null,
        profitYoY: null,
        profitQoQ: null,
        grossMargin: null,
        grossMarginDelta: null,
        netMargin: null,
        netMarginDelta: null,
        cfoToNetIncome: null,
        earningsScore: null,
        tier: 'nodata',
        tierLabel: 'Chưa có BCTC quý',
      });
      continue;
    }

    const latest = parsedQuarters[parsedQuarters.length - 1];
    const prevQ = parsedQuarters.length >= 2 ? parsedQuarters[parsedQuarters.length - 2] : null;
    const yoyQ = parsedQuarters.find(
      q => q._parsed.year === latest._parsed.year - 1 && q._parsed.q === latest._parsed.q
    ) || null;

    // Ưu tiên LNST cổ đông công ty mẹ (chuẩn AGENTS.md Trap #3)
    const getProfit = (q) => (q?.netIncomeParent != null ? Number(q.netIncomeParent) : Number(q?.netIncome ?? 0));
    const getRev = (q) => Number(q?.revenue ?? 0);

    const revLatest = getRev(latest);
    const profLatest = getProfit(latest);

    const revenueYoY = yoyQ ? calcGrowthPct(revLatest, getRev(yoyQ)) : null;
    const revenueQoQ = prevQ ? calcGrowthPct(revLatest, getRev(prevQ)) : null;
    const profitYoY = yoyQ ? calcGrowthPct(profLatest, getProfit(yoyQ)) : null;
    const profitQoQ = prevQ ? calcGrowthPct(profLatest, getProfit(prevQ)) : null;

    const grossMargin = revLatest > 0 && Number(latest.grossProfit) > 0
      ? parseFloat(((Number(latest.grossProfit) / revLatest) * 100).toFixed(1))
      : null;
    const prevGrossMargin = yoyQ && getRev(yoyQ) > 0 && Number(yoyQ.grossProfit) > 0
      ? parseFloat(((Number(yoyQ.grossProfit) / getRev(yoyQ)) * 100).toFixed(1))
      : null;
    const grossMarginDelta = (grossMargin != null && prevGrossMargin != null)
      ? parseFloat((grossMargin - prevGrossMargin).toFixed(1))
      : null;

    const netMargin = latest.netMargin != null
      ? parseFloat(Number(latest.netMargin).toFixed(1))
      : (revLatest > 0 ? parseFloat(((profLatest / revLatest) * 100).toFixed(1)) : null);
    const prevNetMargin = yoyQ
      ? (yoyQ.netMargin != null ? parseFloat(Number(yoyQ.netMargin).toFixed(1)) : (getRev(yoyQ) > 0 ? parseFloat(((getProfit(yoyQ) / getRev(yoyQ)) * 100).toFixed(1)) : null))
      : null;
    const netMarginDelta = (netMargin != null && prevNetMargin != null)
      ? parseFloat((netMargin - prevNetMargin).toFixed(1))
      : null;

    let cfoToNetIncome = null;
    if (Number(latest.cfo) !== 0 && profLatest > 0) {
      cfoToNetIncome = parseFloat((Number(latest.cfo) / profLatest).toFixed(2));
    } else if (fin?.cashflowHealth?.cfoToNetIncome != null) {
      cfoToNetIncome = parseFloat(Number(fin.cashflowHealth.cfoToNetIncome).toFixed(2));
    }

    // Chấm điểm xung lực KQKD quý (0–100)
    let score = 50;
    if (profitYoY != null) {
      if (profitYoY >= 30) score += 25;
      else if (profitYoY >= 15) score += 18;
      else if (profitYoY >= 5) score += 10;
      else if (profitYoY <= -20) score -= 25;
      else if (profitYoY < 0) score -= 12;
    }
    if (revenueYoY != null) {
      if (revenueYoY >= 20) score += 15;
      else if (revenueYoY >= 8) score += 9;
      else if (revenueYoY < -10) score -= 12;
      else if (revenueYoY < 0) score -= 5;
    }
    if (profitQoQ != null) {
      if (profitQoQ >= 10) score += 6;
      else if (profitQoQ <= -15) score -= 6;
    }
    if (netMarginDelta != null) {
      if (netMarginDelta >= 1) score += 5;
      else if (netMarginDelta <= -1.5) score -= 5;
    }
    if (cfoToNetIncome != null) {
      if (cfoToNetIncome >= 1.0) score += 5;
      else if (cfoToNetIncome < 0) score -= 6;
    }
    score = Math.max(0, Math.min(100, Math.round(score)));

    let tier = 'flat';
    let tierLabel = 'Đi ngang';
    if (score >= 75) {
      tier = 'breakout';
      tierLabel = 'Bứt phá';
    } else if (score >= 58) {
      tier = 'solid';
      tierLabel = 'Tăng trưởng tốt';
    } else if (score < 42) {
      tier = 'declining';
      tierLabel = 'Suy giảm';
    }

    items.push({
      symbol: sym,
      sector: fund.sector || '',
      isHolding: heldSet.has(sym),
      hasQuarterlyData: true,
      latestPeriod: latest.period,
      revenue: Math.round(revLatest),
      netIncome: Math.round(profLatest),
      revenueYoY,
      revenueQoQ,
      profitYoY,
      profitQoQ,
      grossMargin,
      grossMarginDelta,
      netMargin,
      netMarginDelta,
      cfoToNetIncome,
      earningsScore: score,
      tier,
      tierLabel,
    });
  }

  items.sort((a, b) => (b.earningsScore ?? -1) - (a.earningsScore ?? -1));

  const valid = items.filter(i => i.hasQuarterlyData);
  const profitYoYs = valid.map(i => i.profitYoY).filter(v => v != null);
  const revYoYs = valid.map(i => i.revenueYoY).filter(v => v != null);

  return {
    items,
    summary: {
      totalSymbols: items.length,
      coveredCount: valid.length,
      breakoutCount: valid.filter(i => i.tier === 'breakout').length,
      solidCount: valid.filter(i => i.tier === 'solid').length,
      flatCount: valid.filter(i => i.tier === 'flat').length,
      decliningCount: valid.filter(i => i.tier === 'declining').length,
      avgProfitYoY: profitYoYs.length > 0 ? parseFloat((profitYoYs.reduce((s, v) => s + v, 0) / profitYoYs.length).toFixed(1)) : null,
      avgRevenueYoY: revYoYs.length > 0 ? parseFloat((revYoYs.reduce((s, v) => s + v, 0) / revYoYs.length).toFixed(1)) : null,
      latestPeriod: valid.length > 0 ? valid.map(v => v.latestPeriod).sort().slice(-1)[0] : '—',
    },
  };
}
