import { db, initDatabase } from '../db.js';
import { adjustCashBalance } from './watchlistAndSettingsRepo.js';

function safeJsonParse(str, fallback) {
  if (!str) return fallback;
  try {
    return JSON.parse(str);
  } catch {
    return fallback;
  }
}

export function mapCorporateAction(r) {
  return {
    id: r.id,
    symbol: r.symbol,
    actionType: r.action_type,
    exDate: r.ex_date,
    settlementDate: r.settlement_date || '',
    eligibleQty: Number(r.eligible_qty || 0),
    ratioReceive: Number(r.ratio_receive || 0),
    ratioBase: Number(r.ratio_base || 1),
    newShares: Number(r.new_shares || 0),
    fractionalShares: Number(r.fractional_shares || 0),
    oddLotCashPrice: Number(r.odd_lot_cash_price || 0),
    oddLotCash: Number(r.odd_lot_cash || 0),
    issuePrice: Number(r.issue_price || 0),
    cashPerShare: Number(r.cash_per_share || 0),
    taxPct: Number(r.tax_pct || 0),
    grossAmount: Number(r.gross_amount || 0),
    taxAmount: Number(r.tax_amount || 0),
    netCashImpact: Number(r.net_cash_impact || 0),
    linkedBuyOrderId: r.linked_buy_order_id || '',
    linkedDividendId: r.linked_dividend_id || '',
    note: r.note || '',
    createdAt: r.created_at || r.ex_date,
    userId: r.user_id || 'demo',
  };
}

export async function getCorporateActions(userId = 'demo') {
  await initDatabase();
  const res = await db.execute({
    sql: 'SELECT * FROM corporate_actions WHERE user_id = ? ORDER BY ex_date DESC, created_at DESC, id DESC;',
    args: [userId],
  });
  return (res.rows || []).map(mapCorporateAction);
}

/**
 * Áp dụng Sự Kiện Quyền nguyên tử (Atomic batch write):
 * - Lưu bản ghi vào corporate_actions
 * - Nếu có buyOrder (Cổ tức CP, Quyền mua ưu đãi, Chia tách) -> INSERT vào buy_orders
 * - Nếu có dividend (Cổ tức CP, Cổ tức tiền mặt) -> INSERT vào dividends
 * - Điều chỉnh tiền mặt (cộng cổ tức tiền mặt / tiền mua lại CP lẻ, trừ tiền nộp mua quyền)
 */
export async function applyCorporateAction(action, { buyOrder = null, dividend = null } = {}, userId = 'demo') {
  await initDatabase();
  const statements = [
    {
      sql: `INSERT INTO corporate_actions
            (id, symbol, action_type, ex_date, settlement_date, eligible_qty, ratio_receive, ratio_base,
             new_shares, fractional_shares, odd_lot_cash_price, odd_lot_cash, issue_price, cash_per_share,
             tax_pct, gross_amount, tax_amount, net_cash_impact, linked_buy_order_id, linked_dividend_id,
             note, created_at, user_id)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
      args: [
        action.id,
        action.symbol,
        action.actionType,
        action.exDate,
        action.settlementDate || '',
        action.eligibleQty || 0,
        action.ratioReceive || 0,
        action.ratioBase || 1,
        action.newShares || 0,
        action.fractionalShares || 0,
        action.oddLotCashPrice || 0,
        action.oddLotCash || 0,
        action.issuePrice || 0,
        action.cashPerShare || 0,
        action.taxPct || 0,
        action.grossAmount || 0,
        action.taxAmount || 0,
        action.netCashImpact || 0,
        action.linkedBuyOrderId || '',
        action.linkedDividendId || '',
        action.note || '',
        action.createdAt,
        userId,
      ],
    },
  ];

  if (buyOrder) {
    statements.push({
      sql: `INSERT INTO buy_orders
            (id, symbol, quantity, price, fee_pct, fee, total_cost, cost_per_share, remaining_qty, date, note, tags, user_id)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
      args: [
        buyOrder.id,
        buyOrder.symbol,
        buyOrder.quantity,
        buyOrder.price,
        buyOrder.feePct || 0,
        buyOrder.fee || 0,
        buyOrder.totalCost,
        buyOrder.costPerShare,
        buyOrder.remainingQty,
        buyOrder.date,
        buyOrder.note || '',
        JSON.stringify(buyOrder.tags || []),
        userId,
      ],
    });
  }

  if (dividend) {
    statements.push({
      sql: `INSERT INTO dividends
            (id, type, symbol, date, quantity, amount_per_share, tax_pct, gross_amount, tax_amount, net_amount, note, created_at, user_id)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
      args: [
        dividend.id,
        dividend.type,
        dividend.symbol,
        dividend.date,
        dividend.quantity,
        dividend.amountPerShare || 0,
        dividend.taxPct || 0,
        dividend.grossAmount || 0,
        dividend.taxAmount || 0,
        dividend.netAmount || 0,
        dividend.note || '',
        dividend.createdAt,
        userId,
      ],
    });
  }

  await db.batch(statements, 'write');

  if (action.netCashImpact && Math.abs(action.netCashImpact) > 0) {
    await adjustCashBalance(action.netCashImpact, userId);
  }

  return action;
}

/**
 * Hoàn tác (Xóa) một Sự Kiện Quyền đã áp dụng:
 * - Chặn nếu lô cổ phiếu sinh ra từ quyền đã được đem đi khớp bán (bảo vệ toàn vẹn FIFO)
 * - Xóa nguyên tử bản ghi corporate_actions + buy_orders + dividends liên kết
 * - Hoàn trả tác động tiền mặt về đúng trạng thái ban đầu
 */
export async function deleteCorporateAction(id, userId = 'demo') {
  await initDatabase();
  const res = await db.execute({
    sql: 'SELECT * FROM corporate_actions WHERE id = ? AND user_id = ?;',
    args: [id, userId],
  });
  if (res.rows.length === 0) {
    const err = new Error('Không tìm thấy bản ghi sự kiện quyền.');
    err.status = 404;
    throw err;
  }

  const action = mapCorporateAction(res.rows[0]);

  if (action.linkedBuyOrderId) {
    const sellRes = await db.execute({
      sql: 'SELECT matched_lots FROM sell_orders WHERE user_id = ?;',
      args: [userId],
    });
    const isUsed = sellRes.rows.some(r =>
      safeJsonParse(r.matched_lots, []).some(m => m.buyOrderId === action.linkedBuyOrderId)
    );
    if (isUsed) {
      const err = new Error(
        `Không thể hoàn tác vì lô cổ phiếu phát sinh từ sự kiện quyền ${action.symbol} đã được sử dụng trong giao dịch bán. Hãy xóa lệnh bán liên quan trước.`
      );
      err.status = 400;
      throw err;
    }
  }

  const statements = [
    {
      sql: 'DELETE FROM corporate_actions WHERE id = ? AND user_id = ?;',
      args: [id, userId],
    },
  ];

  if (action.linkedBuyOrderId) {
    statements.push({
      sql: 'DELETE FROM buy_orders WHERE id = ? AND user_id = ?;',
      args: [action.linkedBuyOrderId, userId],
    });
  }

  if (action.linkedDividendId) {
    statements.push({
      sql: 'DELETE FROM dividends WHERE id = ? AND user_id = ?;',
      args: [action.linkedDividendId, userId],
    });
  }

  await db.batch(statements, 'write');

  if (action.netCashImpact && Math.abs(action.netCashImpact) > 0) {
    await adjustCashBalance(-action.netCashImpact, userId);
  }

  return action;
}
