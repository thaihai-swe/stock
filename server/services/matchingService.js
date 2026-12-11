/**
 * Tính giá vốn còn lại thực tế của 1 mã cổ phiếu:
 * - Nếu mã đã từng bán theo 'average' (Bình quân gia quyền di động chuẩn CTCK):
 *   Áp dụng định luật bảo toàn giá vốn: RemainingCost = Sum(Buy.totalCost) - Sum(Sell.totalCost)
 *   => Giá vốn bình quân (avgCost) GIỮ NGUYÊN KHÔNG ĐỔI sau khi bán bớt (khớp chuẩn VPS/SSI/TCBS).
 * - Nếu mã chỉ dùng các chiến lược chọn lô thuần túy (lowest / highest / fifo):
 *   Giữ nguyên tổng giá vốn của các lô còn remainingQty > 0.
 */
export function computeSymbolRemainingCost(symbol, buyOrders = [], sellOrders = []) {
  const sym = String(symbol || '').toUpperCase();
  const symBuys = buyOrders.filter(b => b.symbol?.toUpperCase() === sym);
  const totalQty = symBuys.reduce((sum, b) => sum + (Number(b.remainingQty) || 0), 0);
  if (totalQty <= 0) {
    return { totalQty: 0, totalCost: 0, avgCost: 0, isAverageActive: false };
  }

  const symSells = (sellOrders || []).filter(s => s.symbol?.toUpperCase() === sym);
  const isAverageActive = symSells.some(s => (s.matchMethod || s.match_method) === 'average');

  let totalCost = 0;
  if (isAverageActive) {
    const grossBuyCost = symBuys.reduce((sum, b) => sum + (Number(b.totalCost ?? ((b.quantity || 0) * (b.price || 0))) || 0), 0);
    const closedSellCost = symSells.reduce((sum, s) => sum + (Number(s.totalCost) || 0), 0);
    totalCost = Math.max(0, Math.round(grossBuyCost - closedSellCost));
  } else {
    totalCost = Math.round(
      symBuys.reduce((sum, b) => sum + ((Number(b.remainingQty) || 0) * (b.costPerShare ?? b.price ?? 0)), 0)
    );
  }

  return {
    totalQty,
    totalCost,
    avgCost: totalQty > 0 ? totalCost / totalQty : 0,
    isAverageActive,
  };
}

export function matchSellOrder(
  symbol,
  quantity,
  sellPrice,
  buyOrders,
  sellFeePct = 0.15,
  matchMethod = 'lowest',
  sellTaxPct = 0.1,
  sellOrders = []
) {
  const sym = symbol.toUpperCase();
  // Sắp xếp các lô mua còn hàng theo phương thức khớp lệnh được chọn
  const available = buyOrders
    .filter(b => b.symbol?.toUpperCase() === sym && b.remainingQty > 0)
    .sort((a, b) => {
      const costA = a.costPerShare || a.price;
      const costB = b.costPerShare || b.price;
      if (matchMethod === 'highest') {
        // Giá vốn cao nhất trước (giảm dần)
        return costB - costA;
      } else if (matchMethod === 'fifo' || matchMethod === 'average') {
        // Mua trước bán trước (theo ngày mua) - với 'average' cũng trừ tồn kho theo FIFO
        return new Date(a.date) - new Date(b.date);
      }
      // Mặc định: Giá vốn thấp nhất trước (tăng dần)
      return costA - costB;
    });

  const totalAvailable = available.reduce((sum, b) => sum + b.remainingQty, 0);
  if (totalAvailable < quantity) {
    throw new Error(
      `Không đủ số lượng. Hiện tại có ${totalAvailable} cp ${sym} có thể bán.`
    );
  }

  const remainingState = computeSymbolRemainingCost(sym, buyOrders, sellOrders);
  const isAverage = matchMethod === 'average' || remainingState.isAverageActive;
  const avgUnitCost = isAverage && totalAvailable > 0
    ? (remainingState.totalCost / totalAvailable)
    : 0;

  let remaining = quantity;
  const matchedLots = [];
  let totalCost = 0;

  for (const lot of available) {
    if (remaining <= 0) break;
    const used = Math.min(lot.remainingQty, remaining);
    const unitCost = isAverage ? avgUnitCost : (lot.costPerShare || lot.price);
    const lotCost = used * unitCost;

    matchedLots.push({
      buyOrderId: lot.id,
      quantityUsed: used,
      buyPrice: lot.price,
      buyFeePct: lot.feePct || 0,
      unitCost: Math.round(unitCost * 100) / 100,
      buyDate: lot.date,
    });
    totalCost += lotCost;
    remaining -= used;
  }

  // Nếu bán tất toán 100% vị thế đang giữ ở chế độ average -> chốt đúng bằng toàn bộ vốn còn lại (0đ sai số làm tròn)
  if (isAverage && quantity === totalAvailable) {
    totalCost = remainingState.totalCost;
  }

  const grossRevenue = quantity * sellPrice;
  const sellFee = Math.round(grossRevenue * (sellFeePct / 100));
  const sellTax = Math.round(grossRevenue * (sellTaxPct / 100));
  const totalRevenue = grossRevenue - sellFee - sellTax; // Tiền thực nhận sau phí môi giới & thuế TNCN bán
  const netPrice = quantity > 0 ? (totalRevenue / quantity) : sellPrice;
  const profitLoss = totalRevenue - totalCost;
  const profitLossPct = totalCost > 0 ? parseFloat(((profitLoss / totalCost) * 100).toFixed(2)) : 0;

  return {
    matchedLots,
    totalCost: Math.round(totalCost),
    grossRevenue: Math.round(grossRevenue),
    netPrice: Math.round(netPrice * 100) / 100,
    fee: sellFee,
    feePct: sellFeePct,
    tax: sellTax,
    taxPct: sellTaxPct,
    totalRevenue: Math.round(totalRevenue),
    netRevenue: Math.round(totalRevenue),
    profitLoss: Math.round(profitLoss),
    profitLossPct,
    matchMethod,
  };
}

export function computePortfolio(buyOrders = [], sellOrders = []) {
  const map = {};
  for (const o of buyOrders) {
    if (o.remainingQty <= 0) continue;
    const sym = o.symbol.toUpperCase();
    if (!map[sym]) map[sym] = { symbol: sym, totalQty: 0, totalCost: 0, lots: [] };
    const unitCost = o.costPerShare || o.price;
    map[sym].totalQty += o.remainingQty;
    map[sym].totalCost += o.remainingQty * unitCost;
    map[sym].lots.push({
      id: o.id,
      qty: o.remainingQty,
      price: o.price,
      costPerShare: unitCost,
      date: o.date,
    });
  }

  return Object.values(map).map(p => {
    const remainingState = computeSymbolRemainingCost(p.symbol, buyOrders, sellOrders);
    const effectiveTotalCost = remainingState.isAverageActive
      ? remainingState.totalCost
      : Math.round(p.totalCost);
    const avgCost = p.totalQty > 0 ? effectiveTotalCost / p.totalQty : 0;
    // Giá hòa vốn tính theo phí bán mặc định 0.15% + thuế TNCN bán 0.10% = 0.25% => breakeven = avgCost / 0.9975
    const breakEvenPrice = avgCost > 0 ? Math.round(avgCost / 0.9975) : 0;
    return {
      ...p,
      totalCost: effectiveTotalCost,
      avgCost,
      breakEvenPrice,
      costBasisMethod: remainingState.isAverageActive ? 'average' : 'lot',
    };
  });
}

export function getTodayString() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}
