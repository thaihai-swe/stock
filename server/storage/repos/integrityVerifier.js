/**
 * Bộ kiểm tra tính nhất quán dữ liệu sổ lệnh (Data Integrity Verifier)
 * Phát hiện sớm các sai lệch:
 * 1. remainingQty của lô mua < 0 hoặc > quantity gốc
 * 2. Tổng remainingQty theo mã ≠ Tổng quantity mua − Tổng quantity bán
 * 3. matchedLots của lệnh bán tham chiếu buyOrderId không tồn tại
 * 4. Tổng giá vốn mua < Tổng giá vốn đã bán (dấu hiệu lỗi phân bổ giá vốn)
 */
export function verifyOrdersIntegrity(buyOrders = [], sellOrders = []) {
  const issues = [];
  const buyMap = new Map();
  const bySymbol = new Map();

  for (const b of (buyOrders || [])) {
    const sym = String(b.symbol || '').toUpperCase();
    buyMap.set(b.id, b);
    if (!bySymbol.has(sym)) {
      bySymbol.set(sym, { boughtQty: 0, soldQty: 0, remainingQty: 0, buyCost: 0, sellCost: 0 });
    }
    const stat = bySymbol.get(sym);
    const qty = Number(b.quantity || 0);
    const rem = Number(b.remainingQty ?? 0);
    stat.boughtQty += qty;
    stat.remainingQty += rem;
    stat.buyCost += Number(b.totalCost ?? qty * Number(b.price || 0));

    if (rem < 0 || rem > qty) {
      issues.push({
        severity: 'error',
        code: 'INVALID_REMAINING_QTY',
        symbol: sym,
        orderId: b.id,
        message: `Lô mua ${sym} (${b.date}) có remainingQty=${rem} không hợp lệ so với quantity=${qty}.`,
      });
    }
  }

  for (const s of (sellOrders || [])) {
    const sym = String(s.symbol || '').toUpperCase();
    if (!bySymbol.has(sym)) {
      bySymbol.set(sym, { boughtQty: 0, soldQty: 0, remainingQty: 0, buyCost: 0, sellCost: 0 });
    }
    const stat = bySymbol.get(sym);
    stat.soldQty += Number(s.quantity || 0);
    stat.sellCost += Number(s.totalCost || 0);

    for (const lot of (s.matchedLots || [])) {
      if (lot.buyOrderId && !buyMap.has(lot.buyOrderId)) {
        issues.push({
          severity: 'warning',
          code: 'ORPHAN_MATCHED_LOT',
          symbol: sym,
          orderId: s.id,
          message: `Lệnh bán ${sym} (${s.date}) tham chiếu lô mua ${lot.buyOrderId} không còn tồn tại.`,
        });
      }
    }
  }

  for (const [sym, stat] of bySymbol.entries()) {
    const expectedRemaining = stat.boughtQty - stat.soldQty;
    if (stat.remainingQty !== expectedRemaining) {
      issues.push({
        severity: 'error',
        code: 'QTY_MISMATCH',
        symbol: sym,
        message: `${sym}: Tổng remainingQty (${stat.remainingQty}) ≠ Tổng mua (${stat.boughtQty}) − Tổng bán (${stat.soldQty}) = ${expectedRemaining}.`,
      });
    }
    if (stat.sellCost > stat.buyCost + 500) {
      issues.push({
        severity: 'warning',
        code: 'COST_BASIS_OVERFLOW',
        symbol: sym,
        message: `${sym}: Tổng giá vốn đã bán (${Math.round(stat.sellCost)}đ) vượt tổng vốn mua (${Math.round(stat.buyCost)}đ).`,
      });
    }
  }

  return {
    ok: issues.filter(i => i.severity === 'error').length === 0,
    checkedSymbols: bySymbol.size,
    buyOrdersCount: (buyOrders || []).length,
    sellOrdersCount: (sellOrders || []).length,
    errorCount: issues.filter(i => i.severity === 'error').length,
    warningCount: issues.filter(i => i.severity === 'warning').length,
    issues,
  };
}
