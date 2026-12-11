import fs from 'fs';
import { REQUESTED_STOCKS_FILE } from '../../config/constants.js';
import { db } from '../../storage/db.js';
import { readJsonCached, invalidateJsonCache } from '../../utils/cachedFileReader.js';
// Ghi nhận mã cổ phiếu vào hàng đợi requested_stocks (đúng 5 trường)
export async function queueRequestedStock(symbol) {
  if (!symbol || typeof symbol !== 'string') return null;
  const sym = symbol.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!sym || sym.length < 2 || sym.length > 8) return null;

  const now = new Date().toISOString();

  // 1. Ghi nhận vào SQLite / Turso DB
  try {
    await db.execute({
      sql: `INSERT OR IGNORE INTO requested_stocks (symbol, requested_at, status, synced_at, error_message)
            VALUES (?, ?, 'PENDING', NULL, NULL);`,
      args: [sym, now]
    });
  } catch (err) {
    console.warn(`Lỗi ghi nhận requested_stocks vào DB cho ${sym}:`, err.message);
  }

  // 2. Đồng bộ file snapshot data/requested_stocks.json
  try {
    const requestsMap = { ...(readJsonCached(REQUESTED_STOCKS_FILE, { fallback: {} }) || {}) };
    if (!requestsMap[sym]) {
      requestsMap[sym] = {
        symbol: sym,
        requested_at: now,
        status: 'PENDING',
        synced_at: null,
        error_message: null
      };
      fs.writeFileSync(REQUESTED_STOCKS_FILE, JSON.stringify(requestsMap, null, 2), 'utf-8');
      invalidateJsonCache(REQUESTED_STOCKS_FILE);
    }
  } catch (err) {
    // bỏ qua lỗi file nếu đang trên môi trường read-only
  }


  return {
    symbol: sym,
    requested_at: now,
    status: 'PENDING',
    synced_at: null,
    error_message: null
  };
}
