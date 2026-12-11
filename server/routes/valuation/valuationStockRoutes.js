import express from 'express';
import fs from 'fs';
import path from 'path';
import {
  DATA_DIR,
  REQUESTED_STOCKS_FILE,
  FINANCIALS_DIR,
  MACRO_INDICATORS_FILE,
  FUNDAMENTALS_CACHE_FILE as FUNDAMENTALS_FILE,
  MACRO_VALUATION_FILE as MACRO_FILE,
} from '../../config/constants.js';
import { db } from '../../storage/db.js';
import { readJsonCached, invalidateJsonCache } from '../../utils/cachedFileReader.js';
import { isPythonAvailable, runPythonScript } from '../../utils/pythonRunner.js';
import { asyncHandler } from '../../middleware/asyncHandler.js';
import { queueRequestedStock } from './requestedStocksHelper.js';

const router = express.Router();
/**
 * 1. GET /api/valuation/stocks
 * Lấy toàn bộ dữ liệu định giá (Graham, DDM, DuPont, Tech Score) từ Local JSON có đệm RAM
 */
router.get('/valuation/stocks', (req, res) => {
  try {
    const data = readJsonCached(FUNDAMENTALS_FILE, { fallback: {} });
    return res.json(data);
  } catch (error) {
    console.error('Lỗi đọc fundamentals_cache.json:', error);
    return res.status(500).json({ error: error.message });
  }
});

/**
 * 3. GET /api/valuation/financials/:symbol
 * Lấy báo cáo tài chính 8 quý và 5 năm chi tiết của từng mã cổ phiếu (Income, Balance, Cash Flow) có đệm RAM
 */
router.get('/valuation/financials/:symbol', async (req, res) => {
  const sym = (req.params.symbol || '').trim().toUpperCase();
  if (!sym) {
    return res.status(400).json({ error: 'Thiếu mã cổ phiếu' });
  }

  const filePath = path.join(FINANCIALS_DIR, `${sym}.json`);
  try {
    const cachedData = readJsonCached(filePath, { fallback: null });
    if (cachedData) {
      return res.json(cachedData);
    }

    // Tự động đưa mã vào hàng đợi requested_stocks nếu chưa có trong kho
    await queueRequestedStock(sym);

    return res.status(404).json({
      error: `Dữ liệu phân tích và BCTC cho mã ${sym} hiện chưa có sẵn trong kho lưu trữ của hệ thống.`,
      queueMessage: `Hệ thống đã tự động ghi nhận mã ${sym} vào hàng đợi yêu cầu dữ liệu. Dữ liệu sẽ tự động được thu thập trong phiên đồng bộ EOD lúc 18:00 tiếp theo!`,
      symbol: sym,
      isQueued: true
    });
  } catch (error) {
    console.error(`Lỗi đọc BCTC cho mã ${sym}:`, error);
    return res.status(500).json({ error: error.message });
  }
});

/**
 * 3.1. GET /api/valuation/order-flow/:symbol
 * Lấy dữ liệu phân tích Cán Cân Lệnh Cá Mập vs Nhỏ Lẻ & CVD (1D & 10D)
 */
router.get('/valuation/order-flow/:symbol', (req, res) => {
  const sym = (req.params.symbol || '').trim().toUpperCase();
  if (!sym) return res.status(400).json({ error: 'Thiếu mã cổ phiếu' });

  const filePath = path.join(FINANCIALS_DIR, `${sym}.json`);
  const finData = readJsonCached(filePath, { fallback: null });
  if (finData && finData.orderFlow) {
    return res.json({ success: true, data: finData.orderFlow });
  }

  return res.status(404).json({
    error: `Chưa có dữ liệu dòng lệnh cho mã ${sym}`,
    symbol: sym
  });
});

/**
 * 3.2. POST /api/valuation/order-flow/:symbol/refresh
 * Làm mới nhanh cán cân lệnh và CVD trong phiên cho mã chỉ định
 */
router.post('/valuation/order-flow/:symbol/refresh', asyncHandler(async (req, res) => {
  const sym = (req.params.symbol || '').trim().toUpperCase();
  if (!sym) return res.status(400).json({ error: 'Thiếu mã cổ phiếu' });

  const filePath = path.join(FINANCIALS_DIR, `${sym}.json`);

  if (!isPythonAvailable()) {
    const finData = readJsonCached(filePath, { fallback: null });
    if (finData?.orderFlow) {
      return res.json({ success: true, data: finData.orderFlow });
    }
    return res.status(404).json({ error: `Chưa có dữ liệu dòng lệnh cho mã ${sym}` });
  }

  const { success, stderr } = await runPythonScript('scripts/fetch_financial_reports.py', [
    '--symbols', sym,
    '--order-flow-only'
  ]);

  if (!success) {
    console.warn(`Lỗi chạy order-flow-only cho ${sym}:`, stderr);
  }

  invalidateJsonCache(filePath);
  const finData = readJsonCached(filePath, { fallback: null });
  if (finData && finData.orderFlow) {
    return res.json({
      success: true,
      message: `Đã làm mới dòng lệnh khớp cho ${sym}!`,
      data: finData.orderFlow
    });
  }

  return res.status(500).json({ error: `Không thể cập nhật dòng lệnh cho mã ${sym}` });
}));

/**
 * 4. GET /api/valuation/raw-json/:type
 * Lấy nội dung file JSON thô để hiển thị trên Raw JSON Inspector
 */
router.get('/valuation/raw-json/:type', (req, res) => {
  const type = req.params.type;
  const symbol = (req.query.symbol || 'HPG').trim().toUpperCase();

  try {
    let targetPath = '';
    let fileName = '';

    if (type === 'macro') {
      targetPath = MACRO_FILE;
      fileName = 'macro_valuation.json';
    } else if (type === 'financials') {
      targetPath = path.join(FINANCIALS_DIR, `${symbol}.json`);
      fileName = `${symbol}.json`;
    } else if (type === 'market-history' || type === 'market_valuation_history') {
      targetPath = MARKET_HISTORY_FILE;
      fileName = 'market_valuation_history.json';
    } else if (type === 'indicators' || type === 'macro_indicators') {
      targetPath = MACRO_INDICATORS_FILE;
      fileName = 'macro_indicators.json';
    } else {
      targetPath = FUNDAMENTALS_FILE;
      fileName = 'fundamentals_cache.json';
    }

    if (fs.existsSync(targetPath)) {
      const content = fs.readFileSync(targetPath, 'utf-8');
      return res.json({
        fileName,
        path: targetPath,
        content
      });
    }

    if (type === 'financials') {
      return res.status(404).json({
        error: `Dữ liệu phân tích và BCTC cho mã ${symbol} hiện chưa có sẵn trong kho lưu trữ của hệ thống. Vui lòng thông báo cho người quản lý để bổ sung mã này vào danh sách theo dõi.`,
        path: targetPath
      });
    }

    return res.status(404).json({
      error: `File ${fileName} không tồn tại trong kho lưu trữ`,
      path: targetPath
    });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
});

/**
 * 6. POST /api/valuation/sync-single/:symbol
 * Kích hoạt cập nhật BCTC riêng cho một mã cổ phiếu cụ thể
 */
router.post('/valuation/sync-single/:symbol', asyncHandler(async (req, res) => {
  const sym = (req.params.symbol || '').trim().toUpperCase();
  if (!sym) {
    return res.status(400).json({ error: 'Thiếu mã cổ phiếu' });
  }

  const filePath = path.join(FINANCIALS_DIR, `${sym}.json`);

  const readLocalData = () => {
    const finData = readJsonCached(filePath, { fallback: null });
    const allFunds = readJsonCached(FUNDAMENTALS_FILE, { fallback: {} });
    const fundData = allFunds[sym] || null;
    return { finData, fundData };
  };

  // Nếu môi trường không thể chạy Python hoặc là môi trường read-only
  if (!isPythonAvailable()) {
    const { finData, fundData } = readLocalData();
    if (finData) {
      return res.json({
        success: true,
        message: `Đã nạp dữ liệu phân tích và BCTC cho mã ${sym} từ kho lưu trữ của hệ thống!`,
        symbol: sym,
        fundamentals: fundData,
        data: finData
      });
    }

    queueRequestedStock(sym).catch(() => {});

    return res.status(202).json({
      success: false,
      isQueued: true,
      message: `Mã ${sym} đã được ghi nhận vào hàng đợi yêu cầu dữ liệu. Hệ thống sẽ tự động thu thập BCTC và định giá trong phiên đồng bộ EOD lúc 18:00 tiếp theo!`,
      symbol: sym
    });
  }

  // Bước 1: Đồng bộ chỉ số cơ bản & định giá từ TradingView cho mã này
  await runPythonScript('scripts/sync_fundamentals.py', ['--symbols', sym]);
  // Bước 2: Đồng bộ BCTC toàn diện (8Q, 5Y, 54 Ratios, Cổ tức, Cổ đông)
  await runPythonScript('scripts/fetch_financial_reports.py', ['--symbols', sym]);

  invalidateJsonCache(filePath);
  invalidateJsonCache(FUNDAMENTALS_FILE);
  const { finData, fundData } = readLocalData();

  if (!finData) {
    queueRequestedStock(sym).catch(() => {});
    return res.status(202).json({
      success: false,
      isQueued: true,
      message: `Mã ${sym} đã được ghi nhận vào hàng đợi yêu cầu dữ liệu. Hệ thống sẽ tự động thu thập BCTC và định giá trong phiên đồng bộ EOD tiếp theo!`,
      symbol: sym
    });
  }

  return res.json({
    success: true,
    message: `Đã tra cứu và cập nhật toàn bộ định giá cho mã ${sym}!`,
    symbol: sym,
    fundamentals: fundData,
    data: finData
  });
}));

/**
 * 7. GET /api/valuation/requested-stocks
 * Lấy danh sách các mã cổ phiếu trong hàng đợi yêu cầu (chuẩn 5 trường)
 */
router.get('/valuation/requested-stocks', asyncHandler(async (req, res) => {
  try {
    const result = await db.execute(`
      SELECT symbol, requested_at, status, synced_at, error_message
      FROM requested_stocks
      ORDER BY requested_at DESC;
    `);
    const rows = result.rows || [];
    return res.json({
      total: rows.length,
      requested_stocks: rows
    });
  } catch (err) {
    // Fallback đọc từ file JSON nếu DB tạm thời chưa sẵn sàng
    const raw = readJsonCached(REQUESTED_STOCKS_FILE, { fallback: {} });
    const list = Object.values(raw);
    return res.json({ total: list.length, requested_stocks: list });
  }
}));

/**
 * 8. POST /api/valuation/ai-refresh/:symbol
 * Kích hoạt cập nhật AI tích hợp riêng cho 1 mã cổ phiếu cụ thể (On-Demand Single Stock Refresh)
 */
router.post('/valuation/ai-refresh/:symbol', asyncHandler(async (req, res) => {
  const sym = (req.params.symbol || '').trim().toUpperCase();
  if (!sym) {
    return res.status(400).json({ error: 'Thiếu mã cổ phiếu' });
  }

  const filePath = path.join(FINANCIALS_DIR, `${sym}.json`);

  if (!isPythonAvailable()) {
    const finData = readJsonCached(filePath, { fallback: null });
    if (finData) {
      return res.json({
        success: true,
        message: `Dữ liệu phân tích AI cho mã ${sym} đã sẵn sàng từ kho lưu trữ.`,
        symbol: sym,
        data: finData
      });
    }
    return res.status(404).json({ error: `Chưa có dữ liệu cho mã ${sym}` });
  }

  const { success, stderr } = await runPythonScript('scripts/generate_ai_insights.py', [
    '--scope', 'stocks',
    '--symbols', sym,
    '--force'
  ]);
  if (!success) {
    console.warn(`Lỗi chạy AI refresh cho ${sym}:`, stderr);
  }

  invalidateJsonCache(filePath);
  const finData = readJsonCached(filePath, { fallback: null });
  if (finData) {
    return res.json({
      success: true,
      message: `Đã làm mới phân tích AI tích hợp cho mã ${sym}!`,
      symbol: sym,
      data: finData
    });
  }
  return res.status(404).json({ error: `Không tìm thấy file BCTC sau khi chạy AI cho ${sym}` });
}));

export default router;
