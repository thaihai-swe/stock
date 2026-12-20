import { db, initDatabase } from './db.js';
import { computePortfolio } from '../services/matchingService.js';
import { verifyOrdersIntegrity } from './repos/integrityVerifier.js';
import { adjustCashBalance } from './repos/watchlistAndSettingsRepo.js';
import { mapCorporateAction } from './repos/corporateActionsRepo.js';
import { v4 as uuidv4 } from 'uuid';

export { getPortfolioAiInsight, savePortfolioAiInsight } from './repos/aiInsightsRepo.js';
export { verifyOrdersIntegrity } from './repos/integrityVerifier.js';
export { addCashDividend, addStockDividend, deleteDividend } from './repos/dividendRepo.js';
export {
  getCorporateActions,
  applyCorporateAction,
  deleteCorporateAction,
  mapCorporateAction,
} from './repos/corporateActionsRepo.js';
export {
  addWatchlistItem,
  deleteWatchlistItem,
  updateSettings,
  adjustCashBalance,
  updateCashBalance,
  getCashBalance,
} from './repos/watchlistAndSettingsRepo.js';

function safeJsonParse(str, fallback) {
  if (!str) return fallback;
  try {
    return JSON.parse(str);
  } catch {
    return fallback;
  }
}

function mapBuyOrder(r) {
  return {
    id: r.id,
    symbol: r.symbol,
    quantity: Number(r.quantity),
    price: Number(r.price),
    feePct: Number(r.fee_pct ?? 0),
    fee: Number(r.fee ?? 0),
    totalCost: Number(r.total_cost),
    costPerShare: Number(r.cost_per_share),
    remainingQty: Number(r.remaining_qty),
    date: r.date,
    note: r.note || '',
    tags: safeJsonParse(r.tags, []),
    userId: r.user_id || 'demo',
  };
}

function mapSellOrder(r) {
  return {
    id: r.id,
    symbol: r.symbol,
    quantity: Number(r.quantity),
    price: Number(r.price),
    feePct: Number(r.fee_pct ?? 0),
    fee: Number(r.fee ?? 0),
    taxPct: Number(r.tax_pct ?? 0.1),
    tax: Number(r.tax ?? 0),
    grossRevenue: Number(r.gross_revenue),
    netRevenue: Number(r.net_revenue ?? (r.gross_revenue - (r.fee ?? 0) - (r.tax ?? 0))),
    totalRevenue: Number(r.net_revenue ?? (r.gross_revenue - (r.fee ?? 0) - (r.tax ?? 0))),
    netPrice: Number(r.quantity) > 0 ? Math.round((Number(r.net_revenue ?? (r.gross_revenue - (r.fee ?? 0) - (r.tax ?? 0))) / Number(r.quantity)) * 100) / 100 : Number(r.price),
    totalCost: Number(r.total_cost),
    profitLoss: Number(r.profit_loss),
    profitLossPct: Number(r.profit_loss_pct),
    matchedLots: safeJsonParse(r.matched_lots, []),
    matchMethod: r.match_method || 'lowest',
    date: r.date,
    note: r.note || '',
    tags: safeJsonParse(r.tags, []),
    userId: r.user_id || 'demo',
  };
}

function mapDividend(r) {
  return {
    id: r.id,
    type: r.type,
    symbol: r.symbol,
    date: r.date,
    quantity: Number(r.quantity),
    amountPerShare: Number(r.amount_per_share || 0),
    taxPct: Number(r.tax_pct || 0),
    grossAmount: Number(r.gross_amount || 0),
    taxAmount: Number(r.tax_amount || 0),
    netAmount: Number(r.net_amount || 0),
    note: r.note || '',
    createdAt: r.created_at || r.date,
    userId: r.user_id || 'demo',
  };
}

function mapWatchlist(r) {
  return {
    id: r.id,
    symbol: r.symbol,
    targetBuyPrice: r.target_buy_price !== null && r.target_buy_price !== undefined ? Number(r.target_buy_price) : null,
    targetSellPrice: r.target_sell_price !== null && r.target_sell_price !== undefined ? Number(r.target_sell_price) : null,
    targetPrice: r.target_price !== null && r.target_price !== undefined ? Number(r.target_price) : null,
    note: r.note || '',
    createdAt: r.created_at,
    userId: r.user_id || 'demo',
  };
}

// 1. Lấy toàn bộ dữ liệu ứng dụng của người dùng cụ thể
export async function getAllData(userId = 'demo') {
  await initDatabase();

  const [buyRes, sellRes, divRes, watchRes, setRes, caRes] = await Promise.all([
    db.execute({
      sql: 'SELECT * FROM buy_orders WHERE user_id = ? ORDER BY date ASC, id ASC;',
      args: [userId],
    }),
    db.execute({
      sql: 'SELECT * FROM sell_orders WHERE user_id = ? ORDER BY date ASC, id ASC;',
      args: [userId],
    }),
    db.execute({
      sql: 'SELECT * FROM dividends WHERE user_id = ? ORDER BY date DESC, id DESC;',
      args: [userId],
    }),
    db.execute({
      sql: 'SELECT * FROM watchlist WHERE user_id = ? ORDER BY created_at DESC;',
      args: [userId],
    }),
    db.execute({
      sql: 'SELECT * FROM app_settings WHERE user_id = ?;',
      args: [userId],
    }),
    db.execute({
      sql: 'SELECT * FROM corporate_actions WHERE user_id = ? ORDER BY ex_date DESC, created_at DESC, id DESC;',
      args: [userId],
    }),
  ]);

  const buyOrders = buyRes.rows.map(mapBuyOrder);
  const sellOrders = sellRes.rows.map(mapSellOrder);
  const dividends = divRes.rows.map(mapDividend);
  const watchlist = watchRes.rows.map(mapWatchlist);
  const corporateActions = (caRes.rows || []).map(mapCorporateAction);

  let settings = {};

  for (const row of setRes.rows) {
    if (row.key === 'settings') {
      const parsed = safeJsonParse(row.value, {});
      if (parsed && typeof parsed === 'object') {
        const { maxAllocationPct, ...rest } = parsed;
        settings = rest;
      }
    }
  }

  const portfolio = computePortfolio(buyOrders, sellOrders);

  return {
    buyOrders,
    sellOrders,
    dividends,
    corporateActions,
    watchlist,
    settings,
    portfolio,
  };
}

// 1b. Lấy danh sách watchlist chuyên biệt của người dùng (Tối ưu hóa 1 query đơn lẻ)
export async function getWatchlist(userId = 'demo') {
  await initDatabase();
  const res = await db.execute({
    sql: 'SELECT * FROM watchlist WHERE user_id = ? ORDER BY created_at DESC;',
    args: [userId],
  });
  return (res.rows || []).map(mapWatchlist);
}

// 1c. Lấy danh sách cổ tức chuyên biệt của người dùng (Tối ưu hóa 1 query đơn lẻ)
export async function getDividends(userId = 'demo') {
  await initDatabase();
  const res = await db.execute({
    sql: 'SELECT * FROM dividends WHERE user_id = ? ORDER BY date DESC, id DESC;',
    args: [userId],
  });
  return (res.rows || []).map(mapDividend);
}

// 1d. Lấy danh sách lệnh mua chuyên biệt của người dùng
export async function getBuyOrders(userId = 'demo') {
  await initDatabase();
  const res = await db.execute({
    sql: 'SELECT * FROM buy_orders WHERE user_id = ? ORDER BY date ASC, id ASC;',
    args: [userId],
  });
  return (res.rows || []).map(mapBuyOrder);
}

// 1e. Lấy danh sách lệnh bán chuyên biệt của người dùng
export async function getSellOrders(userId = 'demo') {
  await initDatabase();
  const res = await db.execute({
    sql: 'SELECT * FROM sell_orders WHERE user_id = ? ORDER BY date ASC, id ASC;',
    args: [userId],
  });
  return (res.rows || []).map(mapSellOrder);
}

// 2. Thao tác Lệnh Mua (Buy Orders)
export async function addBuyOrder(order, userId = 'demo') {
  await initDatabase();
  await db.execute({
    sql: `INSERT INTO buy_orders 
          (id, symbol, quantity, price, fee_pct, fee, total_cost, cost_per_share, remaining_qty, date, note, tags, user_id)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
    args: [
      order.id,
      order.symbol,
      order.quantity,
      order.price,
      order.feePct || 0,
      order.fee || 0,
      order.totalCost,
      order.costPerShare,
      order.remainingQty,
      order.date,
      order.note || '',
      JSON.stringify(order.tags || []),
      userId,
    ],
  });

  // Tự động khấu trừ tiền mặt đúng bằng tổng vốn mua đã chi ra (bao gồm phí mua)
  if (order.totalCost > 0) {
    await adjustCashBalance(-order.totalCost, userId);
  }

  return order;
}

export async function deleteBuyOrder(id, userId = 'demo') {
  await initDatabase();
  const buyRes = await db.execute({
    sql: 'SELECT * FROM buy_orders WHERE id = ? AND user_id = ?;',
    args: [id, userId],
  });
  if (buyRes.rows.length === 0) {
    throw new Error('Không tìm thấy lệnh mua.');
  }
  const buyOrder = mapBuyOrder(buyRes.rows[0]);

  // Kiểm tra xem lệnh mua có đang được dùng trong lệnh bán nào của user không
  const sellRes = await db.execute({
    sql: 'SELECT matched_lots FROM sell_orders WHERE user_id = ?;',
    args: [userId],
  });
  for (const row of sellRes.rows) {
    const lots = safeJsonParse(row.matched_lots, []);
    if (lots.some(m => m.buyOrderId === id)) {
      throw new Error('Không thể xóa vì lệnh mua này đã được dùng trong giao dịch bán.');
    }
  }

  await db.execute({
    sql: 'DELETE FROM buy_orders WHERE id = ? AND user_id = ?;',
    args: [id, userId],
  });

  // Tự động hoàn lại tiền mặt đúng bằng số tiền đã bỏ ra cho lô mua này
  if (buyOrder.totalCost > 0) {
    await adjustCashBalance(buyOrder.totalCost, userId);
  }

  return true;
}

export async function updateBuyOrder(id, updates = {}, userId = 'demo') {
  await initDatabase();
  const buyRes = await db.execute({
    sql: 'SELECT * FROM buy_orders WHERE id = ? AND user_id = ?;',
    args: [id, userId],
  });
  if (buyRes.rows.length === 0) {
    const err = new Error('Không tìm thấy lệnh mua.');
    err.status = 404;
    throw err;
  }

  const existing = mapBuyOrder(buyRes.rows[0]);
  const usedQty = Math.max(0, existing.quantity - existing.remainingQty);

  const nextQty = updates.quantity !== undefined ? Number(updates.quantity) : existing.quantity;
  const nextPrice = updates.price !== undefined ? Number(updates.price) : existing.price;
  const nextFeePct = updates.feePct !== undefined ? Number(updates.feePct) : existing.feePct;
  const nextDate = updates.date !== undefined ? updates.date : existing.date;
  const nextNote = updates.note !== undefined ? updates.note : existing.note;
  const nextTags = updates.tags !== undefined ? updates.tags : existing.tags;

  const priceOrFeeChanged =
    Math.abs(nextPrice - existing.price) > 1e-6 ||
    Math.abs(nextFeePct - existing.feePct) > 1e-6;

  if (usedQty > 0 && priceOrFeeChanged) {
    const err = new Error(
      `Lệnh mua này đã khớp bán ${usedQty.toLocaleString()} cp nên không thể sửa Giá hoặc Phí mua (chỉ có thể sửa Ngày, Ghi chú, Thẻ hoặc tăng Số lượng). Nếu cần sửa giá, hãy xóa lệnh bán liên quan trước.`
    );
    err.status = 400;
    throw err;
  }

  if (nextQty < usedQty) {
    const err = new Error(
      `Số lượng mới (${nextQty.toLocaleString()} cp) không thể nhỏ hơn số lượng đã khớp bán (${usedQty.toLocaleString()} cp).`
    );
    err.status = 400;
    throw err;
  }

  const gross = nextQty * nextPrice;
  const nextFee = Math.round(gross * (nextFeePct / 100));
  const nextTotalCost = Math.round(gross + nextFee);
  const nextCostPerShare = nextQty > 0 ? Math.round((nextTotalCost / nextQty) * 100) / 100 : 0;
  const nextRemainingQty = nextQty - usedQty;

  await db.execute({
    sql: `UPDATE buy_orders
          SET quantity = ?, price = ?, fee_pct = ?, fee = ?, total_cost = ?, cost_per_share = ?, remaining_qty = ?, date = ?, note = ?, tags = ?
          WHERE id = ? AND user_id = ?;`,
    args: [
      nextQty,
      nextPrice,
      nextFeePct,
      nextFee,
      nextTotalCost,
      nextCostPerShare,
      nextRemainingQty,
      nextDate,
      nextNote,
      JSON.stringify(Array.isArray(nextTags) ? nextTags : []),
      id,
      userId,
    ],
  });

  // Điều chỉnh tiền mặt theo phần chênh lệch tổng chi phí mua
  const cashDelta = existing.totalCost - nextTotalCost;
  if (cashDelta !== 0) {
    await adjustCashBalance(cashDelta, userId);
  }

  return {
    ...existing,
    quantity: nextQty,
    price: nextPrice,
    feePct: nextFeePct,
    fee: nextFee,
    totalCost: nextTotalCost,
    costPerShare: nextCostPerShare,
    remainingQty: nextRemainingQty,
    date: nextDate,
    note: nextNote,
    tags: Array.isArray(nextTags) ? nextTags : [],
  };
}

// 3. Thao tác Lệnh Bán (Sell Orders & Khớp FIFO / Highest / Lowest)
export async function executeSellOrder(sellOrder, matchedLots, userId = 'demo') {
  await initDatabase();

  const netRev = sellOrder.netRevenue ?? sellOrder.totalRevenue ?? (sellOrder.grossRevenue - (sellOrder.fee ?? 0) - (sellOrder.tax ?? 0));

  const statements = [
    {
      sql: `INSERT INTO sell_orders
            (id, symbol, quantity, price, fee_pct, fee, tax_pct, tax, gross_revenue, net_revenue, total_cost, profit_loss, profit_loss_pct, matched_lots, match_method, date, note, tags, user_id)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
      args: [
        sellOrder.id,
        sellOrder.symbol,
        sellOrder.quantity,
        sellOrder.price,
        sellOrder.feePct || 0,
        sellOrder.fee || 0,
        sellOrder.taxPct || 0,
        sellOrder.tax || 0,
        sellOrder.grossRevenue,
        netRev,
        sellOrder.totalCost,
        sellOrder.profitLoss,
        sellOrder.profitLossPct,
        JSON.stringify(sellOrder.matchedLots || []),
        sellOrder.matchMethod || 'lowest',
        sellOrder.date,
        sellOrder.note || '',
        JSON.stringify(sellOrder.tags || []),
        userId,
      ],
    },
  ];

  // Khấu trừ số lượng remaining_qty của từng lô mua của user
  for (const m of matchedLots) {
    statements.push({
      sql: `UPDATE buy_orders SET remaining_qty = remaining_qty - ? WHERE id = ? AND user_id = ?;`,
      args: [m.quantityUsed, m.buyOrderId, userId],
    });
  }

  await db.batch(statements, 'write');

  // Tự động cộng tiền mặt đúng bằng số tiền thực nhận thu về từ lệnh bán
  if (netRev > 0) {
    await adjustCashBalance(netRev, userId);
  }

  return sellOrder;
}

export async function deleteSellOrder(id, userId = 'demo') {
  await initDatabase();
  const sellRes = await db.execute({
    sql: 'SELECT * FROM sell_orders WHERE id = ? AND user_id = ?;',
    args: [id, userId],
  });
  if (sellRes.rows.length === 0) {
    throw new Error('Không tìm thấy lệnh bán.');
  }

  const sellOrder = mapSellOrder(sellRes.rows[0]);
  const statements = [
    {
      sql: 'DELETE FROM sell_orders WHERE id = ? AND user_id = ?;',
      args: [id, userId],
    },
  ];

  // Hoàn lại số lượng remaining_qty cho các lô mua tương ứng của user
  for (const m of sellOrder.matchedLots) {
    statements.push({
      sql: `UPDATE buy_orders SET remaining_qty = remaining_qty + ? WHERE id = ? AND user_id = ?;`,
      args: [m.quantityUsed, m.buyOrderId, userId],
    });
  }

  await db.batch(statements, 'write');

  // Tự động thu hồi lại số tiền thực nhận đã cộng trước đây khi bán
  const netRev = sellOrder.netRevenue ?? sellOrder.totalRevenue ?? (sellOrder.grossRevenue - (sellOrder.fee ?? 0) - (sellOrder.tax ?? 0));
  if (netRev > 0) {
    await adjustCashBalance(-netRev, userId);
  }

  return true;
}

export async function updateSellOrder(id, updates = {}, userId = 'demo') {
  await initDatabase();
  const sellRes = await db.execute({
    sql: 'SELECT * FROM sell_orders WHERE id = ? AND user_id = ?;',
    args: [id, userId],
  });
  if (sellRes.rows.length === 0) {
    const err = new Error('Không tìm thấy lệnh bán.');
    err.status = 404;
    throw err;
  }

  const existing = mapSellOrder(sellRes.rows[0]);
  const oldNetRev = existing.netRevenue ?? existing.totalRevenue ?? (existing.grossRevenue - (existing.fee ?? 0) - (existing.tax ?? 0));

  const nextPrice = updates.price !== undefined ? Number(updates.price) : existing.price;
  const nextFeePct = updates.feePct !== undefined ? Number(updates.feePct) : existing.feePct;
  const nextTaxPct = updates.taxPct !== undefined ? Number(updates.taxPct) : existing.taxPct;
  const nextDate = updates.date !== undefined ? updates.date : existing.date;
  const nextNote = updates.note !== undefined ? updates.note : existing.note;
  const nextTags = updates.tags !== undefined ? updates.tags : existing.tags;

  const nextGross = Math.round(existing.quantity * nextPrice);
  const nextFee = Math.round(nextGross * (nextFeePct / 100));
  const nextTax = Math.round(nextGross * (nextTaxPct / 100));
  const nextNetRev = Math.round(nextGross - nextFee - nextTax);
  const nextNetPrice = existing.quantity > 0 ? Math.round((nextNetRev / existing.quantity) * 100) / 100 : nextPrice;
  const nextPL = Math.round(nextNetRev - existing.totalCost);
  const nextPLPct = existing.totalCost > 0 ? parseFloat(((nextPL / existing.totalCost) * 100).toFixed(2)) : 0;

  await db.execute({
    sql: `UPDATE sell_orders
          SET price = ?, fee_pct = ?, fee = ?, tax_pct = ?, tax = ?, gross_revenue = ?, net_revenue = ?, profit_loss = ?, profit_loss_pct = ?, date = ?, note = ?, tags = ?
          WHERE id = ? AND user_id = ?;`,
    args: [
      nextPrice,
      nextFeePct,
      nextFee,
      nextTaxPct,
      nextTax,
      nextGross,
      nextNetRev,
      nextPL,
      nextPLPct,
      nextDate,
      nextNote,
      JSON.stringify(Array.isArray(nextTags) ? nextTags : []),
      id,
      userId,
    ],
  });

  // Điều chỉnh tiền mặt theo chênh lệch tiền thực nhận từ lệnh bán
  const cashDelta = nextNetRev - oldNetRev;
  if (cashDelta !== 0) {
    await adjustCashBalance(cashDelta, userId);
  }

  return {
    ...existing,
    price: nextPrice,
    feePct: nextFeePct,
    fee: nextFee,
    taxPct: nextTaxPct,
    tax: nextTax,
    grossRevenue: nextGross,
    netRevenue: nextNetRev,
    totalRevenue: nextNetRev,
    netPrice: nextNetPrice,
    profitLoss: nextPL,
    profitLossPct: nextPLPct,
    date: nextDate,
    note: nextNote,
    tags: Array.isArray(nextTags) ? nextTags : [],
  };
}

// 4-6. Cổ tức, Watchlist, Cài đặt & Tiền mặt được tách sang server/storage/repos/ (re-export phía trên)

// 7. Khôi phục toàn bộ dữ liệu từ Backup JSON
export async function restoreAllData(fullJson, userId = 'demo') {
  await initDatabase();
  const statements = [
    { sql: 'DELETE FROM buy_orders WHERE user_id = ?;', args: [userId] },
    { sql: 'DELETE FROM sell_orders WHERE user_id = ?;', args: [userId] },
    { sql: 'DELETE FROM dividends WHERE user_id = ?;', args: [userId] },
    { sql: 'DELETE FROM corporate_actions WHERE user_id = ?;', args: [userId] },
    { sql: 'DELETE FROM watchlist WHERE user_id = ?;', args: [userId] },
    { sql: 'DELETE FROM app_settings WHERE user_id = ?;', args: [userId] },
  ];

  if (Array.isArray(fullJson.buyOrders)) {
    for (const o of fullJson.buyOrders) {
      statements.push({
        sql: `INSERT INTO buy_orders 
              (id, symbol, quantity, price, fee_pct, fee, total_cost, cost_per_share, remaining_qty, date, note, tags, user_id)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
        args: [
          o.id,
          o.symbol,
          o.quantity,
          o.price,
          o.feePct || 0,
          o.fee || 0,
          o.totalCost,
          o.costPerShare,
          o.remainingQty,
          o.date,
          o.note || '',
          JSON.stringify(o.tags || []),
          userId,
        ],
      });
    }
  }

  if (Array.isArray(fullJson.sellOrders)) {
    for (const s of fullJson.sellOrders) {
      statements.push({
        sql: `INSERT INTO sell_orders
              (id, symbol, quantity, price, fee_pct, fee, tax_pct, tax, gross_revenue, net_revenue, total_cost, profit_loss, profit_loss_pct, matched_lots, match_method, date, note, tags, user_id)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
        args: [
          s.id,
          s.symbol,
          s.quantity,
          s.price,
          s.feePct || 0,
          s.fee || 0,
          s.taxPct || 0.1,
          s.tax || 0,
          s.grossRevenue,
          s.netRevenue || s.totalRevenue,
          s.totalCost,
          s.profitLoss,
          s.profitLossPct,
          JSON.stringify(s.matchedLots || []),
          s.matchMethod || s.match_method || 'lowest',
          s.date,
          s.note || '',
          JSON.stringify(s.tags || []),
          userId,
        ],
      });
    }
  }

  if (Array.isArray(fullJson.dividends)) {
    for (const d of fullJson.dividends) {
      statements.push({
        sql: `INSERT INTO dividends
              (id, type, symbol, date, quantity, amount_per_share, tax_pct, gross_amount, tax_amount, net_amount, note, created_at, user_id)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
        args: [
          d.id,
          d.type,
          d.symbol,
          d.date,
          d.quantity,
          d.amountPerShare || 0,
          d.taxPct || 5,
          d.grossAmount || 0,
          d.taxAmount || 0,
          d.netAmount || 0,
          d.note || '',
          d.createdAt || d.date,
          userId,
        ],
      });
    }
  }

  if (Array.isArray(fullJson.corporateActions)) {
    for (const ca of fullJson.corporateActions) {
      statements.push({
        sql: `INSERT INTO corporate_actions
              (id, symbol, action_type, ex_date, settlement_date, eligible_qty, ratio_receive, ratio_base,
               new_shares, fractional_shares, odd_lot_cash_price, odd_lot_cash, issue_price, cash_per_share,
               tax_pct, gross_amount, tax_amount, net_cash_impact, linked_buy_order_id, linked_dividend_id,
               note, created_at, user_id)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
        args: [
          ca.id,
          ca.symbol,
          ca.actionType,
          ca.exDate,
          ca.settlementDate || '',
          ca.eligibleQty || 0,
          ca.ratioReceive || 0,
          ca.ratioBase || 1,
          ca.newShares || 0,
          ca.fractionalShares || 0,
          ca.oddLotCashPrice || 0,
          ca.oddLotCash || 0,
          ca.issuePrice || 0,
          ca.cashPerShare || 0,
          ca.taxPct || 0,
          ca.grossAmount || 0,
          ca.taxAmount || 0,
          ca.netCashImpact || 0,
          ca.linkedBuyOrderId || '',
          ca.linkedDividendId || '',
          ca.note || '',
          ca.createdAt || ca.exDate,
          userId,
        ],
      });
    }
  }

  if (Array.isArray(fullJson.watchlist)) {
    for (const w of fullJson.watchlist) {
      statements.push({
        sql: `INSERT INTO watchlist
              (id, symbol, target_buy_price, target_sell_price, target_price, note, created_at, user_id)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?);`,
        args: [
          w.id,
          w.symbol,
          w.targetBuyPrice || null,
          w.targetSellPrice || null,
          w.targetPrice || null,
          w.note || '',
          w.createdAt || new Date().toISOString().slice(0, 10),
          userId,
        ],
      });
    }
  }

  if (fullJson.settings && typeof fullJson.settings === 'object') {
    const { maxAllocationPct, ...cleanSettings } = fullJson.settings;
    if (Object.keys(cleanSettings).length > 0) {
      statements.push({
        sql: `INSERT OR REPLACE INTO app_settings (key, value, user_id) VALUES ('settings', ?, ?);`,
        args: [JSON.stringify(cleanSettings), userId],
      });
    }
  }

  await db.batch(statements, 'write');
  return true;
}

// 8. Sao chép dữ liệu mẫu Demo sang tài khoản cá nhân
export async function cloneDemoDataForUser(targetUserId) {
  if (!targetUserId || targetUserId === 'demo') return false;
  const demoData = await getAllData('demo');

  // Map lại buyOrderId trong matchedLots nếu có
  const buyIdMap = {};
  const clonedBuyOrders = demoData.buyOrders.map(b => {
    const newId = uuidv4();
    buyIdMap[b.id] = newId;
    return { ...b, id: newId };
  });

  const clonedSellOrders = demoData.sellOrders.map(s => {
    const newLots = (s.matchedLots || []).map(m => ({
      ...m,
      buyOrderId: buyIdMap[m.buyOrderId] || m.buyOrderId,
    }));
    return {
      ...s,
      id: uuidv4(),
      matchedLots: newLots,
    };
  });

  const clonedDividends = demoData.dividends.map(d => ({ ...d, id: uuidv4() }));
  const clonedWatchlist = demoData.watchlist.map(w => ({ ...w, id: uuidv4() }));

  await restoreAllData({
    buyOrders: clonedBuyOrders,
    sellOrders: clonedSellOrders,
    dividends: clonedDividends,
    watchlist: clonedWatchlist,
    settings: demoData.settings,
  }, targetUserId);

  return true;
}

// 9. Xoá toàn bộ dữ liệu của người dùng cụ thể (Bảo vệ tài khoản Demo)
export async function clearUserData(userId) {
  if (!userId || userId === 'demo') {
    throw new Error('Không được phép xoá dữ liệu của tài khoản Demo mặc định.');
  }
  await initDatabase();

  const statements = [
    { sql: 'DELETE FROM buy_orders WHERE user_id = ?;', args: [userId] },
    { sql: 'DELETE FROM sell_orders WHERE user_id = ?;', args: [userId] },
    { sql: 'DELETE FROM dividends WHERE user_id = ?;', args: [userId] },
    { sql: 'DELETE FROM corporate_actions WHERE user_id = ?;', args: [userId] },
    { sql: 'DELETE FROM watchlist WHERE user_id = ?;', args: [userId] },
    { sql: 'DELETE FROM app_settings WHERE user_id = ?;', args: [userId] },
    { sql: 'DELETE FROM portfolio_ai_insights WHERE user_id = ?;', args: [userId] },
  ];

  await db.batch(statements, 'write');
  return true;
}

// 10. Kiểm tra tính toàn vẹn dữ liệu sổ lệnh (remainingQty, matchedLots, giá vốn)
export async function verifyUserDataIntegrity(userId = 'demo') {
  const [buyOrders, sellOrders] = await Promise.all([
    getBuyOrders(userId),
    getSellOrders(userId),
  ]);
  return verifyOrdersIntegrity(buyOrders, sellOrders);
}


