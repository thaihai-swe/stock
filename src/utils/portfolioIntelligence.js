/**
 * Động cơ Phân Tích Chuyên Sâu Toàn Danh Mục:
 * 1. Radar Dòng Tiền Lớn & Cấu Trúc Khớp Lệnh (Portfolio Money Flow & Market Profile Radar)
 * 2. Chấm Điểm Danh Mục Theo 4 Triết Lý Kinh Điển (Buffett / Graham / Peter Lynch / CANSLIM)
 */

/**
 * 1. RADAR DÒNG TIỀN LỚN & CẤU TRÚC KHỚP LỆNH TOÀN DANH MỤC
 * Tổng hợp CMF, OBV Trend, VPCI, khoảng cách tới POC (Point of Control),
 * cảnh báo Wyckoff Effort Without Result và VaR 95% từ marketProfile của từng mã đang giữ.
 */
export function computePortfolioMoneyFlowRadar({
  portfolio = [],
  marketPrices = {},
  financialsBySymbol = {},
  fundamentalsMap = {},
} = {}) {
  const activeHoldings = (portfolio || []).filter(p => p && p.symbol && p.totalQty > 0);
  let totalValue = 0;

  const rawItems = activeHoldings.map(p => {
    const sym = p.symbol.toUpperCase();
    const f = fundamentalsMap[sym] || {};
    const fin = financialsBySymbol[sym] || {};
    const mp = fin.marketProfile || null;
    const price = Number(marketPrices[sym]?.price || f.close || p.avgCost || 0);
    const value = Math.round(p.totalQty * price);
    totalValue += value;

    const mf = mp?.moneyFlow || {};
    const vap = mp?.volumeAtPrice || {};
    const wyckoff = mp?.wyckoffEffort || {};
    const tail = mp?.tailRisk || {};
    const archetype = mp?.archetype || {};

    const cmf = Number.isFinite(Number(mf.cmf)) ? parseFloat(Number(mf.cmf).toFixed(3)) : null;
    const cmfStatus = mf.cmfStatus || (cmf !== null ? (cmf >= 0.05 ? 'ACCUMULATION' : (cmf <= -0.05 ? 'DISTRIBUTION' : 'NEUTRAL')) : 'UNKNOWN');
    const obvTrend = mf.obvTrend || 'UNKNOWN';
    const vpci = Number.isFinite(Number(mf.vpci)) ? parseFloat(Number(mf.vpci).toFixed(2)) : null;

    const pocPrice = Number(vap.poc?.priceMid) > 0 ? Math.round(Number(vap.poc.priceMid)) : null;
    const distToPocPct = pocPrice && price > 0
      ? parseFloat((((price - pocPrice) / pocPrice) * 100).toFixed(2))
      : null;

    const wyckoffAlert = Boolean(wyckoff.effortWithoutResultDetected);
    const wyckoffState = wyckoff.state || 'UNKNOWN';
    const var95 = Number.isFinite(Number(tail.var95)) ? parseFloat(Number(tail.var95).toFixed(2)) : null;

    // Tổng hợp tín hiệu dòng tiền (Flow Signal)
    let flowSignal = 'neutral';
    let flowLabel = '⚖️ Cân bằng';
    if (mp) {
      const isAcc = cmfStatus === 'ACCUMULATION' || (cmf !== null && cmf >= 0.05);
      const isDist = cmfStatus === 'DISTRIBUTION' || (cmf !== null && cmf <= -0.05);
      const isObvBull = obvTrend === 'BULLISH_FLOW';
      const isObvBear = obvTrend === 'BEARISH_FLOW';

      if (isAcc && isObvBull) {
        flowSignal = 'strong_accumulation';
        flowLabel = '🟢 Gom mạnh';
      } else if (isAcc || isObvBull) {
        flowSignal = 'accumulation';
        flowLabel = '📈 Tích lũy';
      } else if (isDist && isObvBear) {
        flowSignal = 'strong_distribution';
        flowLabel = '🔴 Phân phối mạnh';
      } else if (isDist || isObvBear) {
        flowSignal = 'distribution';
        flowLabel = '📉 Áp lực bán';
      }
    } else {
      flowSignal = 'unknown';
      flowLabel = '— Chưa có dữ liệu';
    }

    return {
      symbol: sym,
      sector: f.sector || f.industry || 'Khác',
      price,
      value,
      weightPct: 0,
      hasMarketProfile: Boolean(mp),
      cmf,
      cmfStatus,
      obvTrend,
      vpci,
      pocPrice,
      distToPocPct,
      wyckoffAlert,
      wyckoffState,
      var95,
      archetypeName: archetype.name || '',
      flowSignal,
      flowLabel,
    };
  });

  let accumulationWeight = 0;
  let distributionWeight = 0;
  let neutralWeight = 0;
  let abovePocCount = 0;
  let belowPocCount = 0;
  let wyckoffAlertsCount = 0;
  let weightedCmfSum = 0;
  let cmfWeightSum = 0;
  let coveredWeight = 0;

  const items = rawItems
    .map(item => {
      const weight = totalValue > 0 ? item.value / totalValue : 0;
      const weightPct = parseFloat((weight * 100).toFixed(1));

      if (item.hasMarketProfile) coveredWeight += weight;
      if (item.flowSignal === 'strong_accumulation' || item.flowSignal === 'accumulation') {
        accumulationWeight += weightPct;
      } else if (item.flowSignal === 'strong_distribution' || item.flowSignal === 'distribution') {
        distributionWeight += weightPct;
      } else if (item.hasMarketProfile) {
        neutralWeight += weightPct;
      }

      if (item.distToPocPct !== null) {
        if (item.distToPocPct >= 0) abovePocCount += 1;
        else belowPocCount += 1;
      }
      if (item.wyckoffAlert) wyckoffAlertsCount += 1;
      if (item.cmf !== null) {
        weightedCmfSum += weight * item.cmf;
        cmfWeightSum += weight;
      }

      return { ...item, weightPct };
    })
    .sort((a, b) => (b.cmf ?? -99) - (a.cmf ?? -99));

  const portfolioCmf = cmfWeightSum > 0 ? parseFloat((weightedCmfSum / cmfWeightSum).toFixed(3)) : null;

  let verdict = 'Chưa tải được dữ liệu dòng tiền (Market Profile) cho danh mục.';
  let verdictTone = 'neutral';
  if (coveredWeight > 0) {
    if (accumulationWeight >= 55) {
      verdict = `Dòng tiền lớn đang TÍCH LŨY áp đảo (${accumulationWeight.toFixed(0)}% vốn danh mục) — cấu trúc nâng đỡ tốt.`;
      verdictTone = 'good';
    } else if (distributionWeight >= 50) {
      verdict = `Cảnh báo PHÂN PHỐI: ${distributionWeight.toFixed(0)}% vốn đang chịu áp lực rút dòng tiền lớn — cần rà soát điểm quản trị rủi ro.`;
      verdictTone = 'danger';
    } else {
      verdict = `Dòng tiền phân hóa (${accumulationWeight.toFixed(0)}% tích lũy · ${distributionWeight.toFixed(0)}% phân phối) — chọn lọc theo từng mã.`;
      verdictTone = 'info';
    }
  }

  return {
    items,
    summary: {
      totalValue: Math.round(totalValue),
      coveragePct: Math.round(coveredWeight * 100),
      portfolioCmf,
      accumulationWeightPct: parseFloat(accumulationWeight.toFixed(1)),
      distributionWeightPct: parseFloat(distributionWeight.toFixed(1)),
      neutralWeightPct: parseFloat(neutralWeight.toFixed(1)),
      abovePocCount,
      belowPocCount,
      wyckoffAlertsCount,
      verdict,
      verdictTone,
    },
  };
}

/**
 * 2. CHẤM ĐIỂM DANH MỤC THEO 4 TRIẾT LÝ KINH ĐIỂN
 * (Warren Buffett · Benjamin Graham · Peter Lynch / GARP · William O'Neil / CANSLIM)
 */
const PHILOSOPHY_META = [
  {
    id: 'buffett',
    name: 'Warren Buffett',
    shortName: 'Buffett (Chất lượng)',
    icon: '🏰',
    tagline: 'Hào khí kinh tế (Moat), ROE cao bền vững, biên lãi dày & nợ thận trọng',
  },
  {
    id: 'graham',
    name: 'Benjamin Graham',
    shortName: 'Graham (Giá trị)',
    icon: '🛡️',
    tagline: 'Định giá rẻ (P/E ≤ 15, P/B ≤ 1.5, tích số ≤ 22.5) & biên an toàn sâu',
  },
  {
    id: 'lynch',
    name: 'Peter Lynch (GARP)',
    shortName: 'Lynch (GARP)',
    icon: '🌱',
    tagline: 'Tăng trưởng hợp lý (PEG ≤ 1.2, tăng trưởng 10–35%, P/E không quá nóng)',
  },
  {
    id: 'canslim',
    name: 'CANSLIM (O\'Neil)',
    shortName: 'CANSLIM (Động lượng)',
    icon: '🚀',
    tagline: 'Tăng trưởng bứt phá, gần đỉnh 52 tuần, ROE mạnh & thanh khoản tổ chức',
  },
];

function scoreStockPhilosophies(symbol, fund = {}, fin = {}) {
  const sectorStr = String(fund.sector || fund.industry || '').toLowerCase();
  const isFinancial = sectorStr.includes('ngân hàng') || sectorStr.includes('tài chính') || sectorStr.includes('bảo hiểm') || sectorStr.includes('chứng khoán') || sectorStr.includes('bank') || sectorStr.includes('financ');

  const pe = Number(fund.valuation?.pe ?? 0);
  const pb = Number(fund.valuation?.pb ?? 0);
  const mos = Number(fund.valuation?.marginOfSafety);
  const roe = Number(fund.profitability?.roe ?? fin.financialRatios?.profitability?.roe ?? 0);
  const roa = Number(fund.profitability?.roa ?? fin.financialRatios?.profitability?.roa ?? 0);
  const netMargin = Number(fund.profitability?.netMargin ?? fin.financialRatios?.profitability?.netMargin ?? 0);
  const grossMargin = Number(fund.profitability?.grossMargin ?? fin.financialRatios?.profitability?.grossMargin ?? 0);
  const debtToEquity = Number(fund.health?.debtToEquity ?? fin.financialRatios?.leverage?.debtToEquity ?? 0);
  const currentRatio = Number(fund.health?.currentRatio ?? fin.financialRatios?.liquidity?.currentRatio ?? 1.2);
  const volume = Number(fund.performance?.avgVol30d || fund.volume || 0);
  const range52w = Number(fund.performance?.range52wPercent ?? 50);

  // Tăng trưởng từ BCTC (CAGR 3Y hoặc YoY)
  const epsGrowth = Number(fin.cagr?.epsCagr3Y ?? fin.cagr?.netIncomeCagr3Y ?? (roe > 15 ? 14 : 8));
  const revGrowth = Number(fin.cagr?.revenueCagr3Y ?? 12);
  const fcfPositive = Number(fin.cashflowHealth?.latestFcf ?? 1) > 0 || isFinancial;
  const peg = pe > 0 && epsGrowth > 0 ? pe / epsGrowth : 99;

  // 1. Warren Buffett (5 tiêu chí × 20 điểm = 100)
  const buffettChecks = [
    { label: 'ROE ≥ 15%', passed: roe >= 15 },
    { label: 'ROA ≥ 7% (hoặc NH ≥ 1.2%)', passed: isFinancial ? roa >= 1.2 : roa >= 7 },
    { label: 'Biên lãi dày (Net ≥ 10% hoặc Gross ≥ 20%)', passed: netMargin >= 10 || grossMargin >= 20 },
    { label: 'Đòn bẩy an toàn', passed: isFinancial ? true : debtToEquity <= 1.0 },
    { label: 'Dòng tiền dương / Biên an toàn tốt', passed: fcfPositive || (Number.isFinite(mos) && mos >= 10) },
  ];

  // 2. Benjamin Graham (5 tiêu chí × 20 điểm = 100)
  const grahamChecks = [
    { label: '0 < P/E ≤ 15x', passed: pe > 0 && pe <= 15 },
    { label: '0 < P/B ≤ 1.5x', passed: pb > 0 && pb <= 1.5 },
    { label: 'Tích số Graham (P/E × P/B) ≤ 22.5', passed: pe > 0 && pb > 0 && (pe * pb) <= 22.5 },
    { label: 'Biên an toàn MoS ≥ 15%', passed: Number.isFinite(mos) && mos >= 15 },
    { label: 'Thanh khoản / Nợ an toàn', passed: isFinancial ? pb <= 1.6 : (currentRatio >= 1.3 && debtToEquity <= 1.2) },
  ];

  // 3. Peter Lynch / GARP (5 tiêu chí × 20 điểm = 100)
  const lynchChecks = [
    { label: 'PEG ≤ 1.2', passed: peg > 0 && peg <= 1.2 },
    { label: 'Tăng trưởng LN 10%–35%', passed: epsGrowth >= 10 && epsGrowth <= 35 },
    { label: 'P/E hợp lý (≤ 20x)', passed: pe > 0 && pe <= 20 },
    { label: 'ROE ≥ 14%', passed: roe >= 14 },
    { label: 'Nợ thận trọng', passed: isFinancial ? true : debtToEquity <= 1.0 },
  ];

  // 4. CANSLIM (5 tiêu chí × 20 điểm = 100)
  const canslimChecks = [
    { label: 'Tăng trưởng LN ≥ 15%', passed: epsGrowth >= 15 },
    { label: 'Tăng trưởng DT ≥ 12%', passed: revGrowth >= 12 },
    { label: 'Gần đỉnh 52 tuần (≥ 75%)', passed: range52w >= 75 },
    { label: 'ROE ≥ 17%', passed: roe >= 17 },
    { label: 'Thanh khoản tổ chức (≥ 300k cp)', passed: volume >= 300_000 },
  ];

  const calcScore = (checks) => Math.round((checks.filter(c => c.passed).length / checks.length) * 100);

  return {
    buffett: { score: calcScore(buffettChecks), checks: buffettChecks },
    graham: { score: calcScore(grahamChecks), checks: grahamChecks },
    lynch: { score: calcScore(lynchChecks), checks: lynchChecks },
    canslim: { score: calcScore(canslimChecks), checks: canslimChecks },
  };
}

export function computePortfolioPhilosophies({
  portfolio = [],
  marketPrices = {},
  fundamentalsMap = {},
  financialsBySymbol = {},
} = {}) {
  const activeHoldings = (portfolio || []).filter(p => p && p.symbol && p.totalQty > 0);
  let totalValue = 0;

  const rawItems = activeHoldings.map(p => {
    const sym = p.symbol.toUpperCase();
    const fund = fundamentalsMap[sym] || {};
    const fin = financialsBySymbol[sym] || {};
    const price = Number(marketPrices[sym]?.price || fund.close || p.avgCost || 0);
    const value = Math.round(p.totalQty * price);
    totalValue += value;

    const scores = scoreStockPhilosophies(sym, fund, fin);
    const bestPhil = PHILOSOPHY_META.reduce((best, meta) => {
      if (!best || scores[meta.id].score > scores[best.id].score) return meta;
      return best;
    }, null);

    return {
      symbol: sym,
      sector: fund.sector || fund.industry || 'Khác',
      value,
      weightPct: 0,
      scores: {
        buffett: scores.buffett.score,
        graham: scores.graham.score,
        lynch: scores.lynch.score,
        canslim: scores.canslim.score,
      },
      details: scores,
      bestPhilosophy: bestPhil?.id || 'buffett',
      bestPhilosophyName: bestPhil?.shortName || '',
    };
  });

  const weightedTotals = { buffett: 0, graham: 0, lynch: 0, canslim: 0 };

  const items = rawItems
    .map(item => {
      const weight = totalValue > 0 ? item.value / totalValue : 0;
      const weightPct = parseFloat((weight * 100).toFixed(1));
      weightedTotals.buffett += weight * item.scores.buffett;
      weightedTotals.graham += weight * item.scores.graham;
      weightedTotals.lynch += weight * item.scores.lynch;
      weightedTotals.canslim += weight * item.scores.canslim;
      return { ...item, weightPct };
    })
    .sort((a, b) => b.value - a.value);

  const philosophyScores = PHILOSOPHY_META.map(meta => ({
    ...meta,
    score: Math.round(weightedTotals[meta.id]),
  }));

  const sortedPhils = [...philosophyScores].sort((a, b) => b.score - a.score);
  const dominantPhilosophy = sortedPhils[0] || philosophyScores[0];

  // Tìm mã "lệch chuẩn" nhất theo phong cách chủ đạo của danh mục
  const outlierStock = items.length > 0 && dominantPhilosophy
    ? [...items].sort((a, b) => a.scores[dominantPhilosophy.id] - b.scores[dominantPhilosophy.id])[0]
    : null;

  const isOutlierSignificant = Boolean(
    outlierStock && dominantPhilosophy && outlierStock.scores[dominantPhilosophy.id] <= 40
  );

  return {
    items,
    philosophyScores,
    summary: {
      totalValue: Math.round(totalValue),
      dominantPhilosophy,
      outlierStock: isOutlierSignificant ? outlierStock : null,
      lowestAlignedStock: outlierStock,
    },
  };
}
