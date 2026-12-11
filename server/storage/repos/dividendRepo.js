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

export async function addCashDividend(record, userId = 'demo') {
  await initDatabase();
  await db.execute({
    sql: `INSERT INTO dividends
          (id, type, symbol, date, quantity, amount_per_share, tax_pct, gross_amount, tax_amount, net_amount, note, created_at, user_id)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
    args: [
      record.id,
      record.type,
      record.symbol,
      record.date,
      record.quantity,
      record.amountPerShare || 0,
      record.taxPct || 5,
      record.grossAmount || 0,
      record.taxAmount || 0,
      record.netAmount || 0,
      record.note || '',
      record.createdAt,
      userId,
    ],
  });

  if (record.netAmount > 0) {
    await adjustCashBalance(record.netAmount, userId);
  }

  return record;
}

export async function addStockDividend(record, bonusBuyOrder, userId = 'demo') {
  await initDatabase();
  const statements = [
    {
      sql: `INSERT INTO dividends
            (id, type, symbol, date, quantity, amount_per_share, tax_pct, gross_amount, tax_amount, net_amount, note, created_at, user_id)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
      args: [
        record.id,
        record.type,
        record.symbol,
        record.date,
        record.quantity,
        0,
        0,
        0,
        0,
        0,
        record.note || '',
        record.createdAt,
        userId,
      ],
    },
    {
      sql: `INSERT INTO buy_orders
            (id, symbol, quantity, price, fee_pct, fee, total_cost, cost_per_share, remaining_qty, date, note, tags, user_id)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
      args: [
        bonusBuyOrder.id,
        bonusBuyOrder.symbol,
        bonusBuyOrder.quantity,
        0,
        0,
        0,
        0,
        0,
        bonusBuyOrder.quantity,
        bonusBuyOrder.date,
        bonusBuyOrder.note || '',
        JSON.stringify(bonusBuyOrder.tags || []),
        userId,
      ],
    },
  ];

  await db.batch(statements, 'write');
  return record;
}

export async function deleteDividend(id, userId = 'demo') {
  await initDatabase();
  const divRes = await db.execute({
    sql: 'SELECT * FROM dividends WHERE id = ? AND user_id = ?;',
    args: [id, userId],
  });
  if (divRes.rows.length === 0) {
    throw new Error('Không tìm thấy bản ghi cổ tức.');
  }

  const d = divRes.rows[0];
  const statements = [
    {
      sql: 'DELETE FROM dividends WHERE id = ? AND user_id = ?;',
      args: [id, userId],
    },
  ];

  if (d.type === 'STOCK') {
    const buyRes = await db.execute({
      sql: "SELECT * FROM buy_orders WHERE symbol = ? AND price = 0 AND note LIKE ? AND user_id = ?;",
      args: [d.symbol, `%${d.date}%`, userId],
    });
    if (buyRes.rows.length > 0) {
      const buyId = buyRes.rows[0].id;
      const sellRes = await db.execute({
        sql: 'SELECT matched_lots FROM sell_orders WHERE user_id = ?;',
        args: [userId],
      });
      const isUsed = sellRes.rows.some(r =>
        safeJsonParse(r.matched_lots, []).some(m => m.buyOrderId === buyId)
      );
      if (!isUsed) {
        statements.push({
          sql: 'DELETE FROM buy_orders WHERE id = ? AND user_id = ?;',
          args: [buyId, userId],
        });
      }
    }
  }

  await db.batch(statements, 'write');

  if (d.type === 'CASH' && Number(d.net_amount || 0) > 0) {
    await adjustCashBalance(-Number(d.net_amount), userId);
  }

  return true;
}
