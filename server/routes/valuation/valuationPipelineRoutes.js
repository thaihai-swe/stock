import express from 'express';
import fs from 'fs';
import {
  PORTFOLIO_AI_FILE,
  FUNDAMENTALS_CACHE_FILE as FUNDAMENTALS_FILE,
} from '../../config/constants.js';
import { getPortfolioAiInsight, savePortfolioAiInsight } from '../../storage/sqliteStore.js';
import { readJsonCached, invalidateJsonCache } from '../../utils/cachedFileReader.js';
import { isPythonAvailable, runPythonScript } from '../../utils/pythonRunner.js';
import { generateAiCopilotInsight } from '../../services/aiCopilotService.js';
import { asyncHandler } from '../../middleware/asyncHandler.js';

const router = express.Router();
/**
 * 5. POST /api/valuation/sync
 * Kích hoạt đồng bộ toàn bộ pipeline: TradingView + BCTC + Vĩ Mô VN-Index
 */
router.post('/valuation/sync', asyncHandler(async (req, res) => {
  const getLatestFundamentals = () => readJsonCached(FUNDAMENTALS_FILE, { fallback: {} });

  if (!isPythonAvailable()) {
    const latestData = getLatestFundamentals();
    return res.json({
      success: true,
      message: 'Hệ thống đang hoạt động trên dữ liệu đồng bộ định kỳ mới nhất. Để cập nhật dữ liệu thị trường mới, vui lòng thông báo cho người quản lý.',
      data: latestData,
      note: 'Dữ liệu kho lưu trữ định kỳ'
    });
  }

  const { success, stdout, stderr } = await runPythonScript('scripts/run_pipeline.py', ['--cadence', 'all']);
  const latestData = getLatestFundamentals();

  if (!success) {
    console.warn('Python sync execution note:', stderr);
    return res.json({
      success: true,
      message: 'Hệ thống đang hoạt động trên dữ liệu đồng bộ định kỳ mới nhất. Để cập nhật dữ liệu thị trường mới, vui lòng thông báo cho người quản lý.',
      data: latestData,
      note: 'Đã nạp bộ nhớ cache cục bộ'
    });
  }

  return res.json({
    success: true,
    message: 'Đã hoàn tất đồng bộ toàn bộ pipeline định giá, BCTC và vĩ mô!',
    output: stdout,
    data: latestData
  });
}));

/**
 * 9. GET /api/portfolio/ai-stress-test
 * Đọc báo cáo sức khỏe danh mục & mô phỏng chịu tải vĩ mô theo người dùng (0ms)
 */
router.get('/portfolio/ai-stress-test', asyncHandler(async (req, res) => {
  const userId = req.user?.id || req.query?.userId || 'demo';

  // 1. Đọc từ Tầng 1: ACID Database portfolio_ai_insights theo user_id
  const dbInsight = await getPortfolioAiInsight(userId);
  if (dbInsight) {
    return res.json(dbInsight);
  }

  // 2. Fallback nếu là tài khoản demo và có file local
  if (userId === 'demo') {
    const raw = readJsonCached(PORTFOLIO_AI_FILE, { fallback: null });
    if (raw) {
      return res.json(raw);
    }
  }

  // 3. Fallback mặc định
  return res.json({
    healthScore: 'Chưa có dữ liệu',
    healthVerdict: 'Chưa có báo cáo sức khỏe danh mục. Vui lòng bấm Làm Mới để phân tích.',
    summary: '',
    portfolioBeta: 1.0,
    cashWeightPct: 0.0,
    macroSensitivity: {
      interestRateRisk: 'Chưa phân tích',
      fxRisk: 'Chưa phân tích',
      cyclicalRisk: 'Chưa phân tích'
    },
    stressTestScenarios: [],
    rebalancingRecommendations: [],
    status: 'none',
    updatedAt: null
  });
}));

/**
 * 10. POST /api/portfolio/ai-stress-test/refresh
 * Kích hoạt sinh lại báo cáo sức khỏe danh mục on-demand theo người dùng
 */
router.post('/portfolio/ai-stress-test/refresh', asyncHandler(async (req, res) => {
  const userId = req.user?.id || req.body?.userId || req.query?.userId || 'demo';

  if (!isPythonAvailable()) {
    const existing = await getPortfolioAiInsight(userId);
    // Ghi nhận trạng thái PENDING vào database để batch job Python / GitHub Actions xử lý
    await savePortfolioAiInsight(userId, {
      ...(existing || {}),
      status: 'PENDING'
    });
    return res.status(202).json({
      success: true,
      isQueued: true,
      message: 'Yêu cầu làm mới AI danh mục đã được ghi nhận vào hàng đợi! Hệ thống sẽ phân tích chuyên sâu trong phiên đồng bộ tiếp theo.',
      data: existing ? { ...existing, status: 'PENDING' } : { status: 'PENDING' }
    });
  }

  const { success, stderr } = await runPythonScript('scripts/generate_ai_insights.py', [
    '--scope', 'portfolio',
    '--user-id', userId,
    '--force'
  ]);
  if (!success) {
    console.warn('Lỗi chạy portfolio AI refresh:', stderr);
  }

  const updated = await getPortfolioAiInsight(userId);
  if (updated) {
    return res.json({
      success: true,
      isQueued: false,
      message: 'Đã hoàn tất đánh giá sức khỏe danh mục & mô phỏng chịu tải!',
      data: updated
    });
  }

  if (userId === 'demo') {
    const raw = readJsonCached(PORTFOLIO_AI_FILE, { fallback: null });
    if (raw) {
      return res.json({
        success: true,
        isQueued: false,
        message: 'Đã hoàn tất đánh giá sức khỏe danh mục & mô phỏng chịu tải!',
        data: raw
      });
    }
  }

  return res.status(500).json({ error: 'Không thể tạo báo cáo danh mục' });
}));

/**
 * 11. POST /api/ai/copilot
 * Dịch vụ AI Copilot thống nhất cho 6 phân hệ:
 * performance_review | trading_coach | news_catalyst | exit_strategy | earnings_digest | rebalance_brief
 */
router.post('/ai/copilot', asyncHandler(async (req, res) => {
  const userId = req.user?.id || 'demo';
  const { scope, context = {}, force = false } = req.body || {};

  if (!scope) {
    return res.status(400).json({ error: 'Thiếu tham số scope cho AI Copilot' });
  }

  const insight = await generateAiCopilotInsight({ scope, context, userId, force: Boolean(force) });
  return res.json({ success: true, data: insight });
}));

export default router;
