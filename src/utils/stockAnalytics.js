import {
  CAPITAL_MODES,
  getOrderDateKey,
  computeSymbolHoldingCost,
  computeTotalHoldingCost,
  computeSymbolCapitalMetrics,
  computePortfolioCapitalMetrics,
} from './analytics/capitalMetrics.js';

export {
  CAPITAL_MODES,
  computeSymbolHoldingCost,
  computeTotalHoldingCost,
  computeSymbolCapitalMetrics,
  computePortfolioCapitalMetrics,
} from './analytics/capitalMetrics.js';
export {
  computeRiskAdjustedRatios,
  computeOpportunityCost,
} from './analytics/riskAndOpportunity.js';
export {
  computeBenchmarkComparison,
} from './analytics/benchmarkEngine.js';
/**
 * Engine Phân Tích Lãi / Lỗ Tích Luỹ Theo Từng Mã Cổ Phiếu (Per-Stock Cumulative P&L Engine)
 */
export function computeStockPerformance(buyOrders = [], sellOrders = [], dividends = [], marketPrices = {}, options = {}) {
  const { startDate = '', endDate = '', capitalMode = CAPITAL_MODES.PEAK_NET } = options;
  const isPeriodFilterActive = Boolean(startDate || endDate);

  // Bộ lọc ngày chuẩn YYYY-MM-DD
  const isDateInPeriod = (dateStr) => {
    if (!isPeriodFilterActive) return true;
    const d = getOrderDateKey(dateStr);
    if (startDate && d < startDate) return false;
    if (endDate && d > endDate) return false;
    return true;
  };

  const periodSellOrders = isPeriodFilterActive
    ? sellOrders.filter(s => isDateInPeriod(s.date))
    : sellOrders;

  const periodDividends = isPeriodFilterActive
    ? dividends.filter(d => isDateInPeriod(d.date))
    : dividends;

  const periodBuyOrders = isPeriodFilterActive
    ? buyOrders.filter(b => isDateInPeriod(b.date))
    : buyOrders;

  // 1. Gom nhóm danh sách các mã duy nhất từng xuất hiện
  const symbolSet = new Set();
  buyOrders.forEach(b => b.symbol && symbolSet.add(b.symbol.toUpperCase()));
  sellOrders.forEach(s => s.symbol && symbolSet.add(s.symbol.toUpperCase()));
  dividends.forEach(d => d.symbol && symbolSet.add(d.symbol.toUpperCase()));

  const allSymbols = Array.from(symbolSet).sort();

  // 2. Tính toán chi tiết cho từng mã cổ phiếu
  const rawStockList = allSymbols.map(symbol => {
    const allSymbolBuys = buyOrders.filter(b => b.symbol?.toUpperCase() === symbol);
    const allSymbolSells = sellOrders.filter(s => s.symbol?.toUpperCase() === symbol);
    const allSymbolDivs = dividends.filter(d => d.symbol?.toUpperCase() === symbol);

    const symbolBuysInPeriod = periodBuyOrders.filter(b => b.symbol?.toUpperCase() === symbol);
    const symbolSells = periodSellOrders.filter(s => s.symbol?.toUpperCase() === symbol);
    const symbolDivs = periodDividends.filter(d => d.symbol?.toUpperCase() === symbol);

    // a. Khối lượng và giá vốn đang còn nắm giữ (vị thế mở thực tế — đồng bộ chuẩn CTCK khi có bán 'average')
    const holdingQty = allSymbolBuys.reduce((sum, b) => sum + (b.remainingQty !== undefined ? b.remainingQty : b.quantity), 0);
    const holdingCost = computeSymbolHoldingCost(allSymbolBuys, allSymbolSells);
    const avgCost = holdingQty > 0 ? Math.round(holdingCost / holdingQty) : 0;
    const isHolding = holdingQty > 0;
    const status = isHolding ? 'HOLDING' : 'CLOSED';

    // b. Nếu đang bật lọc chu kỳ mà mã này không có bất kỳ lệnh mua/bán/cổ tức nào trong kỳ và không nắm giữ, đánh dấu bỏ qua
    const hasActivityInPeriod = symbolBuysInPeriod.length > 0 || symbolSells.length > 0 || symbolDivs.length > 0;
    if (isPeriodFilterActive && !hasActivityInPeriod && !isHolding) {
      return null;
    }

    // c. Tính toán dòng vốn thực theo thời gian (xử lý đảo hàng, T0, vị thế đầu kỳ)
    const capitalMetrics = computeSymbolCapitalMetrics({
      allBuys: allSymbolBuys,
      allSells: allSymbolSells,
      allDivs: allSymbolDivs,
      startDate,
      endDate,
      holdingCost,
    });

    const {
      openingCostBasis,
      peakNetCapital,
      peakActiveCost,
      totalBuyVolume,
      capitalTurnover,
      roundTrips,
    } = capitalMetrics;

    let capitalBasis = peakNetCapital;
    if (capitalMode === CAPITAL_MODES.PEAK_ACTIVE) {
      capitalBasis = peakActiveCost;
    } else if (capitalMode === CAPITAL_MODES.GROSS_BUY) {
      capitalBasis = totalBuyVolume;
    }
    const totalInvested = capitalBasis;

    // d. Lãi / Lỗ đã chốt từ các lệnh bán trong kỳ (Realized P&L)
    const realizedPL = symbolSells.reduce((sum, s) => sum + (s.profitLoss || 0), 0);
    const sellCount = symbolSells.length;
    const winTrades = symbolSells.filter(s => (s.profitLoss || 0) > 0);
    const lossTrades = symbolSells.filter(s => (s.profitLoss || 0) < 0);
    const winCount = winTrades.length;
    const lossCount = lossTrades.length;
    const winRate = sellCount > 0 ? parseFloat(((winCount / sellCount) * 100).toFixed(1)) : 0;

    // e. Giá thị trường và Lãi / Lỗ tạm tính hiện tại (Unrealized P&L)
    const quote = marketPrices[symbol];
    const livePrice = quote?.price || null;
    let unrealizedPL = 0;
    let unrealizedPLPct = 0;
    let marketVal = holdingCost;

    if (holdingQty > 0 && livePrice) {
      marketVal = holdingQty * livePrice;
      unrealizedPL = marketVal - holdingCost;
      unrealizedPLPct = holdingCost > 0 ? parseFloat(((unrealizedPL / holdingCost) * 100).toFixed(2)) : 0;
    }

    // f. Cổ tức đã nhận trong kỳ
    const cashDividends = symbolDivs
      .filter(d => d.type === 'CASH')
      .reduce((sum, d) => sum + (d.netAmount || 0), 0);
    const stockDividends = symbolDivs
      .filter(d => d.type === 'STOCK')
      .reduce((sum, d) => sum + (d.quantity || 0), 0);

    // g. Tổng Lãi / Lỗ Tích Luỹ Chu Kỳ (Cumulative P&L)
    // = Lãi đã chốt trong kỳ + Lãi tạm tính hiện tại (nếu đang giữ) + Cổ tức tiền mặt trong kỳ
    const cumulativePL = realizedPL + (holdingQty > 0 ? unrealizedPL : 0) + cashDividends;

    // h. Tỷ suất sinh lời chu kỳ (ROI %) theo 3 phương pháp
    const calcRoi = (denom) => (denom > 0 ? parseFloat(((cumulativePL / denom) * 100).toFixed(2)) : 0);
    const roiByPeakNet = calcRoi(peakNetCapital);
    const roiByPeakActive = calcRoi(peakActiveCost);
    const roiByGrossBuy = calcRoi(totalBuyVolume);
    const roiPct = calcRoi(capitalBasis);

    // i. Mốc thời gian giao dịch đầu tiên & gần nhất trong kỳ
    const activeBuys = isPeriodFilterActive ? symbolBuysInPeriod : allSymbolBuys;
    const allDates = [
      ...activeBuys.map(b => b.date),
      ...symbolSells.map(s => s.date),
      ...symbolDivs.map(d => d.date),
    ].filter(Boolean).sort();
    const firstTradeDate = allDates[0] || '';
    const lastTradeDate = allDates[allDates.length - 1] || '';

    return {
      symbol,
      status,
      isHolding,
      holdingQty,
      holdingCost,
      avgCost,
      livePrice,
      marketVal,
      openingCostBasis,
      peakNetCapital,
      peakActiveCost,
      totalBuyVolume,
      capitalBasis,
      capitalTurnover,
      roundTrips,
      totalInvested,
      realizedPL,
      sellCount,
      winCount,
      lossCount,
      winRate,
      unrealizedPL: isHolding ? unrealizedPL : 0,
      unrealizedPLPct: isHolding ? unrealizedPLPct : 0,
      cashDividends,
      stockDividends,
      cumulativePL,
      roiPct,
      roiByPeakNet,
      roiByPeakActive,
      roiByGrossBuy,
      buyCount: activeBuys.length,
      divCount: symbolDivs.length,
      totalTrades: activeBuys.length + symbolSells.length + symbolDivs.length,
      firstTradeDate,
      lastTradeDate,
    };
  });

  const stockList = rawStockList.filter(Boolean);

  // 3. Tính toán các mã nổi bật (Key Highlights)
  const sortedByCumulative = [...stockList].sort((a, b) => b.cumulativePL - a.cumulativePL);
  const topProfitStock = sortedByCumulative.find(s => s.cumulativePL > 0) || null;
  const topLossStock = [...stockList].sort((a, b) => a.cumulativePL - b.cumulativePL).find(s => s.cumulativePL < 0) || null;
  const topDividendStock = [...stockList].sort((a, b) => b.cashDividends - a.cashDividends).find(s => s.cashDividends > 0) || null;

  const totalAllCumulativePL = stockList.reduce((sum, s) => sum + s.cumulativePL, 0);
  const totalAllRealizedPL = stockList.reduce((sum, s) => sum + s.realizedPL, 0);
  const totalAllCashDividends = stockList.reduce((sum, s) => sum + s.cashDividends, 0);
  const totalAllUnrealizedPL = stockList.reduce((sum, s) => sum + (s.isHolding ? s.unrealizedPL : 0), 0);

  const totalSells = stockList.reduce((sum, s) => sum + s.sellCount, 0);
  const totalWins = stockList.reduce((sum, s) => sum + s.winCount, 0);
  const overallWinRate = totalSells > 0 ? parseFloat(((totalWins / totalSells) * 100).toFixed(1)) : 0;

  return {
    stockList,
    topProfitStock,
    topLossStock,
    topDividendStock,
    totalAllCumulativePL,
    totalAllRealizedPL,
    totalAllCashDividends,
    totalAllUnrealizedPL,
    overallWinRate,
    totalSymbols: stockList.length,
    holdingSymbolsCount: stockList.filter(s => s.isHolding).length,
    closedSymbolsCount: stockList.filter(s => !s.isHolding).length,
  };
}
