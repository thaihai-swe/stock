import { computePortfolioCapitalMetrics } from './stockAnalytics.js';

/**
 * 1. ĐÓNG GÓP LỢI NHUẬN THEO THỜI GIAN (THÁNG / QUÝ) & PHÂN RÃ TỪNG MÃ CỔ PHIẾU
 */
function getPeriodKeyAndLabel(dateStr, granularity = 'month') {
  const clean = dateStr ? String(dateStr).slice(0, 10) : '';
  if (!clean || clean.length < 7) return null;
  const [year, monthStr] = clean.split('-');
  const month = Number(monthStr);
  if (!year || !month || month < 1 || month > 12) return null;

  if (granularity === 'quarter') {
    const q = Math.ceil(month / 3);
    return { key: `${year}-Q${q}`, label: `Q${q}/${year}` };
  }
  return { key: `${year}-${String(month).padStart(2, '0')}`, label: `${String(month).padStart(2, '0')}/${year}` };
}

export function computePeriodicProfitContribution({
  buyOrders = [],
  sellOrders = [],
  dividends = [],
  granularity = 'month', // 'month' | 'quarter'
  holdingCost = 0,
} = {}) {
  const safeHoldingCost = holdingCost || buyOrders.reduce((s, o) => s + ((o.remainingQty || 0) * (o.costPerShare || o.price)), 0);
  const capitalMetrics = computePortfolioCapitalMetrics({
    buyOrders,
    sellOrders,
    dividends,
    holdingCost: safeHoldingCost,
  });
  const baseCapital = capitalMetrics.peakNetCapital > 0 ? capitalMetrics.peakNetCapital : 0;

  const periodMap = new Map();

  const ensurePeriod = (key, label) => {
    if (!periodMap.has(key)) {
      periodMap.set(key, {
        key,
        label,
        realizedPL: 0,
        cashDividend: 0,
        revenue: 0,
        sellCount: 0,
        divCount: 0,
        bySymbol: new Map(),
      });
    }
    return periodMap.get(key);
  };

  const ensureSymbolBucket = (periodObj, symbol) => {
    const sym = String(symbol || 'KHÁC').toUpperCase();
    if (!periodObj.bySymbol.has(sym)) {
      periodObj.bySymbol.set(sym, {
        symbol: sym,
        realizedPL: 0,
        cashDividend: 0,
        tradesCount: 0,
      });
    }
    return periodObj.bySymbol.get(sym);
  };

  for (const s of (sellOrders || [])) {
    const pInfo = getPeriodKeyAndLabel(s.date, granularity);
    if (!pInfo) continue;
    const period = ensurePeriod(pInfo.key, pInfo.label);
    const pl = Number(s.profitLoss) || 0;
    const rev = Number(s.netRevenue ?? s.totalRevenue ?? (s.quantity * s.price)) || 0;

    period.realizedPL += pl;
    period.revenue += rev;
    period.sellCount += 1;

    const symBucket = ensureSymbolBucket(period, s.symbol);
    symBucket.realizedPL += pl;
    symBucket.tradesCount += 1;
  }

  for (const d of (dividends || [])) {
    if (d.type !== 'CASH') continue;
    const pInfo = getPeriodKeyAndLabel(d.date, granularity);
    if (!pInfo) continue;
    const period = ensurePeriod(pInfo.key, pInfo.label);
    const netAmt = Number(d.netAmount) || 0;
    if (netAmt <= 0) continue;

    period.cashDividend += netAmt;
    period.divCount += 1;

    const symBucket = ensureSymbolBucket(period, d.symbol);
    symBucket.cashDividend += netAmt;
  }

  const sortedKeys = Array.from(periodMap.keys()).sort();
  let runningCumulative = 0;

  const periods = sortedKeys.map(key => {
    const raw = periodMap.get(key);
    const realizedPL = Math.round(raw.realizedPL);
    const cashDividend = Math.round(raw.cashDividend);
    const totalReturn = realizedPL + cashDividend;
    runningCumulative += totalReturn;

    const contributionPctPts = baseCapital > 0
      ? parseFloat(((totalReturn / baseCapital) * 100).toFixed(2))
      : 0;

    const contributors = Array.from(raw.bySymbol.values())
      .map(c => {
        const totalPL = Math.round(c.realizedPL + c.cashDividend);
        return {
          symbol: c.symbol,
          realizedPL: Math.round(c.realizedPL),
          cashDividend: Math.round(c.cashDividend),
          totalPL,
          tradesCount: c.tradesCount,
          contributionPctPts: baseCapital > 0 ? parseFloat(((totalPL / baseCapital) * 100).toFixed(2)) : 0,
        };
      })
      .sort((a, b) => Math.abs(b.totalPL) - Math.abs(a.totalPL));

    const positiveContribs = [...contributors].filter(c => c.totalPL > 0).sort((a, b) => b.totalPL - a.totalPL);
    const negativeContribs = [...contributors].filter(c => c.totalPL < 0).sort((a, b) => a.totalPL - b.totalPL);

    return {
      key: raw.key,
      label: raw.label,
      realizedPL,
      cashDividend,
      totalReturn,
      profitLoss: totalReturn, // tương thích tiện dụng cho chart
      revenue: Math.round(raw.revenue),
      count: raw.sellCount,
      divCount: raw.divCount,
      cumulativePL: runningCumulative,
      contributionPctPts,
      contributors,
      topContributor: positiveContribs[0] || null,
      worstContributor: negativeContribs[0] || null,
    };
  });

  let bestPeriod = null;
  let worstPeriod = null;
  let totalSellCount = 0;
  let totalRealizedPL = 0;
  let totalCashDividends = 0;
  let positivePeriodsCount = 0;

  for (const p of periods) {
    if (!bestPeriod || p.totalReturn > bestPeriod.totalReturn) bestPeriod = p;
    if (!worstPeriod || p.totalReturn < worstPeriod.totalReturn) worstPeriod = p;
    totalSellCount += p.count;
    totalRealizedPL += p.realizedPL;
    totalCashDividends += p.cashDividend;
    if (p.totalReturn > 0) positivePeriodsCount += 1;
  }

  return {
    periods,
    summary: {
      granularity,
      baseCapital,
      totalPeriods: periods.length,
      positivePeriodsCount,
      totalSellCount,
      totalRealizedPL: Math.round(totalRealizedPL),
      totalCashDividends: Math.round(totalCashDividends),
      finalCumulativePL: periods.length > 0 ? periods[periods.length - 1].cumulativePL : 0,
      bestPeriod,
      worstPeriod,
    },
  };
}

/**
 * 2. KỊCH BẢN "NẾU... THÌ" — CHẾ ĐỘ 1: SỐC THỊ TRƯỜNG VN-INDEX THEO BETA
 */
export function simulateMarketShock({
  portfolio = [],
  marketPrices = {},
  fundamentalsMap = {},
  cashBalance = 0,
  vnindexChangePct = -10,
} = {}) {
  const safeCash = Number(cashBalance) || 0;
  const shockPct = Number.isFinite(Number(vnindexChangePct)) ? Number(vnindexChangePct) : 0;

  let currentStockVal = 0;
  let projectedStockVal = 0;
  let weightedBetaSum = 0;

  const items = (portfolio || [])
    .filter(p => p && p.symbol && p.totalQty > 0)
    .map(p => {
      const sym = p.symbol.toUpperCase();
      const price = Number(marketPrices[sym]?.price || p.avgCost || 0);
      const currentVal = Math.round(p.totalQty * price);
      const rawBeta = Number(fundamentalsMap[sym]?.technicals?.beta);
      const hasRealBeta = Number.isFinite(rawBeta) && rawBeta > 0;
      const beta = hasRealBeta ? parseFloat(rawBeta.toFixed(2)) : 1.0;

      const projectedChangePct = parseFloat(Math.max(-95, shockPct * beta).toFixed(2));
      const projectedPrice = Math.max(0, Math.round(price * (1 + projectedChangePct / 100)));
      const projectedVal = Math.round(p.totalQty * projectedPrice);
      const deltaVal = projectedVal - currentVal;
      const sector = fundamentalsMap[sym]?.sector || fundamentalsMap[sym]?.industry || 'Khác';

      currentStockVal += currentVal;
      projectedStockVal += projectedVal;
      weightedBetaSum += currentVal * beta;

      return {
        symbol: sym,
        qty: p.totalQty,
        sector,
        price,
        projectedPrice,
        beta,
        hasRealBeta,
        currentVal,
        projectedVal,
        deltaVal,
        projectedChangePct,
      };
    })
    .sort((a, b) => a.deltaVal - b.deltaVal);

  const totalDeltaVal = projectedStockVal - currentStockVal;
  const stockImpactPct = currentStockVal > 0
    ? parseFloat(((totalDeltaVal / currentStockVal) * 100).toFixed(2))
    : 0;
  const currentNav = currentStockVal + safeCash;
  const projectedNav = projectedStockVal + safeCash;
  const navImpactPct = currentNav > 0
    ? parseFloat(((totalDeltaVal / currentNav) * 100).toFixed(2))
    : 0;
  const portfolioBeta = currentStockVal > 0
    ? parseFloat((weightedBetaSum / currentStockVal).toFixed(2))
    : 1.0;

  // Khi sốc giảm: mã chịu đòn nặng nhất là deltaVal âm nhất, phòng thủ tốt nhất là projectedChangePct cao nhất
  const hardestHit = items.length > 0
    ? (shockPct <= 0 ? items[0] : items[items.length - 1])
    : null;
  const mostDefensive = items.length > 0
    ? [...items].sort((a, b) => a.beta - b.beta)[0]
    : null;

  return {
    vnindexChangePct: shockPct,
    items,
    summary: {
      currentStockVal: Math.round(currentStockVal),
      projectedStockVal: Math.round(projectedStockVal),
      totalDeltaVal: Math.round(totalDeltaVal),
      stockImpactPct,
      currentNav: Math.round(currentNav),
      projectedNav: Math.round(projectedNav),
      navImpactPct,
      cashBalance: Math.round(safeCash),
      portfolioBeta,
      hardestHit,
      mostDefensive,
    },
  };
}

/**
 * 3. KỊCH BẢN "NẾU... THÌ" — CHẾ ĐỘ 2: MÔ PHỎNG CƠ CẤU / ĐỔI MÃ (TRADE SWITCH WHAT-IF)
 */
function summarizePortfolioState(holdingsMap, cashBalance, fundamentalsMap) {
  let stockValue = 0;
  let weightedBetaSum = 0;
  const sectorMap = new Map();
  const list = [];

  for (const h of holdingsMap.values()) {
    if (h.qty <= 0 || h.price <= 0) continue;
    const val = Math.round(h.qty * h.price);
    const rawBeta = Number(fundamentalsMap[h.symbol]?.technicals?.beta);
    const beta = Number.isFinite(rawBeta) && rawBeta > 0 ? rawBeta : 1.0;
    const sector = fundamentalsMap[h.symbol]?.sector || fundamentalsMap[h.symbol]?.industry || 'Khác';

    stockValue += val;
    weightedBetaSum += val * beta;
    sectorMap.set(sector, (sectorMap.get(sector) || 0) + val);
    list.push({ symbol: h.symbol, qty: h.qty, price: h.price, value: val, beta, sector });
  }

  const totalNav = Math.round(stockValue + cashBalance);
  const stockWeightPct = totalNav > 0 ? parseFloat(((stockValue / totalNav) * 100).toFixed(1)) : 0;
  const cashWeightPct = totalNav > 0 ? parseFloat(((cashBalance / totalNav) * 100).toFixed(1)) : 0;
  const portfolioBeta = stockValue > 0 ? parseFloat((weightedBetaSum / stockValue).toFixed(2)) : 0;

  const holdings = list
    .map(item => ({
      ...item,
      weightPct: stockValue > 0 ? parseFloat(((item.value / stockValue) * 100).toFixed(1)) : 0,
    }))
    .sort((a, b) => b.value - a.value);

  const sectorWeights = Array.from(sectorMap.entries())
    .map(([sector, value]) => ({
      sector,
      value: Math.round(value),
      weightPct: stockValue > 0 ? parseFloat(((value / stockValue) * 100).toFixed(1)) : 0,
    }))
    .sort((a, b) => b.value - a.value);

  return {
    stockValue: Math.round(stockValue),
    cashBalance: Math.round(cashBalance),
    totalNav,
    stockWeightPct,
    cashWeightPct,
    portfolioBeta,
    holdingsCount: holdings.length,
    holdings,
    sectorWeights,
    maxStock: holdings[0] || null,
    maxSector: sectorWeights[0] || null,
  };
}

export function simulatePortfolioWhatIf({
  portfolio = [],
  marketPrices = {},
  fundamentalsMap = {},
  cashBalance = 0,
  actions = [], // [{ type: 'BUY' | 'SELL', symbol, quantity, price }]
  buyFeePct = 0.15,
  sellFeePct = 0.15,
  sellTaxPct = 0.1,
} = {}) {
  const beforeMap = new Map();
  for (const p of (portfolio || [])) {
    if (!p || !p.symbol || p.totalQty <= 0) continue;
    const sym = p.symbol.toUpperCase();
    const price = Number(marketPrices[sym]?.price || p.avgCost || 0);
    beforeMap.set(sym, { symbol: sym, qty: p.totalQty, price });
  }

  const before = summarizePortfolioState(beforeMap, Number(cashBalance) || 0, fundamentalsMap);

  const afterMap = new Map();
  for (const [k, v] of beforeMap.entries()) {
    afterMap.set(k, { ...v });
  }

  let simCash = Number(cashBalance) || 0;
  let totalBuySimulated = 0;
  let totalSellSimulated = 0;

  for (const act of (actions || [])) {
    if (!act || !act.symbol) continue;
    const sym = String(act.symbol).trim().toUpperCase();
    const qty = Math.max(0, Math.round(Number(act.quantity) || 0));
    if (!sym || qty <= 0) continue;

    const existing = afterMap.get(sym);
    const fallbackPrice = existing?.price || Number(marketPrices[sym]?.price || fundamentalsMap[sym]?.price || 0);
    const price = Number(act.price) > 0 ? Number(act.price) : fallbackPrice;
    if (price <= 0) continue;

    if (act.type === 'SELL') {
      const sellQty = existing ? Math.min(existing.qty, qty) : 0;
      if (sellQty <= 0) continue;
      const gross = sellQty * price;
      const netProceeds = gross * (1 - (sellFeePct + sellTaxPct) / 100);
      simCash += netProceeds;
      totalSellSimulated += gross;
      existing.qty -= sellQty;
      existing.price = price;
      if (existing.qty <= 0) afterMap.delete(sym);
    } else if (act.type === 'BUY') {
      const gross = qty * price;
      const totalCost = gross * (1 + buyFeePct / 100);
      simCash -= totalCost;
      totalBuySimulated += gross;
      if (existing) {
        existing.qty += qty;
        existing.price = price;
      } else {
        afterMap.set(sym, { symbol: sym, qty, price });
      }
    }
  }

  const after = summarizePortfolioState(afterMap, simCash, fundamentalsMap);

  // Ghép bảng đối chiếu tỷ trọng ngành trước / sau
  const allSectors = Array.from(new Set([
    ...before.sectorWeights.map(s => s.sector),
    ...after.sectorWeights.map(s => s.sector),
  ]));
  const sectorComparison = allSectors
    .map(sector => {
      const bSec = before.sectorWeights.find(s => s.sector === sector);
      const aSec = after.sectorWeights.find(s => s.sector === sector);
      const beforePct = bSec ? bSec.weightPct : 0;
      const afterPct = aSec ? aSec.weightPct : 0;
      return {
        sector,
        beforePct,
        afterPct,
        deltaPct: parseFloat((afterPct - beforePct).toFixed(1)),
      };
    })
    .sort((a, b) => Math.max(b.afterPct, b.beforePct) - Math.max(a.afterPct, a.beforePct));

  return {
    before,
    after,
    sectorComparison,
    deltas: {
      betaDelta: parseFloat((after.portfolioBeta - before.portfolioBeta).toFixed(2)),
      cashPctDelta: parseFloat((after.cashWeightPct - before.cashWeightPct).toFixed(1)),
      stockValueDelta: after.stockValue - before.stockValue,
      maxStockWeightDelta: parseFloat(((after.maxStock?.weightPct || 0) - (before.maxStock?.weightPct || 0)).toFixed(1)),
      totalBuySimulated: Math.round(totalBuySimulated),
      totalSellSimulated: Math.round(totalSellSimulated),
    },
  };
}
