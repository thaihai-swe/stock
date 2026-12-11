import { db, initDatabase } from '../db.js';

function safeJsonParse(str, fallback) {
  if (!str) return fallback;
  try {
    return JSON.parse(str);
  } catch {
    return fallback;
  }
}

export async function addWatchlistItem(item, userId = 'demo') {
  await initDatabase();
  await db.execute({
    sql: `INSERT INTO watchlist
          (id, symbol, target_buy_price, target_sell_price, target_price, note, created_at, user_id)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?);`,
    args: [
      item.id,
      item.symbol,
      item.targetBuyPrice || null,
      item.targetSellPrice || null,
      item.targetPrice || null,
      item.note || '',
      item.createdAt,
      userId,
    ],
  });
  return item;
}

export async function deleteWatchlistItem(id, userId = 'demo') {
  await initDatabase();
  await db.execute({
    sql: 'DELETE FROM watchlist WHERE id = ? AND user_id = ?;',
    args: [id, userId],
  });
  return true;
}

export async function updateSettings(settings, userId = 'demo') {
  await initDatabase();
  await db.execute({
    sql: `INSERT OR REPLACE INTO app_settings (key, value, user_id) VALUES ('settings', ?, ?);`,
    args: [JSON.stringify(settings), userId],
  });
  return settings;
}

export async function adjustCashBalance(delta, userId = 'demo') {
  await initDatabase();
  const res = await db.execute({
    sql: "SELECT value FROM app_settings WHERE key = 'settings' AND user_id = ?;",
    args: [userId],
  });
  let currentSettings = {};
  if (res.rows && res.rows.length > 0) {
    currentSettings = safeJsonParse(res.rows[0].value, {});
  }
  const currentCash = Number(currentSettings.cashBalance) || 0;
  const newCash = Math.round(currentCash + delta);
  currentSettings.cashBalance = newCash;
  await db.execute({
    sql: "INSERT OR REPLACE INTO app_settings (key, value, user_id) VALUES ('settings', ?, ?);",
    args: [JSON.stringify(currentSettings), userId],
  });
  return newCash;
}

export async function updateCashBalance(cashBalance, userId = 'demo') {
  await initDatabase();
  const res = await db.execute({
    sql: "SELECT value FROM app_settings WHERE key = 'settings' AND user_id = ?;",
    args: [userId],
  });
  let currentSettings = {};
  if (res.rows && res.rows.length > 0) {
    currentSettings = safeJsonParse(res.rows[0].value, {});
  }
  currentSettings.cashBalance = Number(cashBalance) || 0;
  await db.execute({
    sql: "INSERT OR REPLACE INTO app_settings (key, value, user_id) VALUES ('settings', ?, ?);",
    args: [JSON.stringify(currentSettings), userId],
  });
  return currentSettings.cashBalance;
}

export async function getCashBalance(userId = 'demo') {
  await initDatabase();
  const res = await db.execute({
    sql: "SELECT value FROM app_settings WHERE key = 'settings' AND user_id = ?;",
    args: [userId],
  });
  if (res.rows && res.rows.length > 0) {
    const currentSettings = safeJsonParse(res.rows[0].value, {});
    return Number(currentSettings.cashBalance) || 0;
  }
  return 0;
}
