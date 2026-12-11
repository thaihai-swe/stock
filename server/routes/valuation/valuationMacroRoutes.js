import express from 'express';
import {
  MACRO_CONFIG,
  MACRO_THRESHOLDS,
  MACRO_NARRATIVES,
  AI_MACRO_CONFIG,
  AI_INSIGHTS_CACHE_FILE,
  MACRO_INDICATORS_FILE,
  MARKET_HISTORY_FILE,
  MACRO_VALUATION_FILE as MACRO_FILE,
} from '../../config/constants.js';
import { readJsonCached } from '../../utils/cachedFileReader.js';
import { asyncHandler } from '../../middleware/asyncHandler.js';

const router = express.Router();
const dnseCache = new Map();
const CACHE_TTL_INTRADAY = 60 * 60 * 1000;
const CACHE_TTL_DAILY = 60 * 60 * 1000;
/**
 * 2. GET /api/valuation/macro
 * Lấy nhiệt kế định giá VN-Index, P/E Bands, Z-Score và khuyến nghị phân bổ tiền mặt có đệm RAM
 */
router.get('/valuation/macro', (req, res) => {
  try {
    const rawMacro = readJsonCached(MACRO_FILE, { fallback: null });
    if (rawMacro) {
      const macroData = { ...rawMacro };

      // Tầng phòng thủ Zero-Downtime AI Cache: Nạp fallback từ ai_insights_cache.json nếu macro_valuation.json chưa có
      const aiCache = readJsonCached(AI_INSIGHTS_CACHE_FILE, { fallback: {} });
      if (aiCache && typeof aiCache === 'object') {
        if (!macroData.weeklyPulse && aiCache.weeklyPulse) macroData.weeklyPulse = aiCache.weeklyPulse;
        if (!macroData.sectorTransmission && aiCache.sectorTransmission) macroData.sectorTransmission = aiCache.sectorTransmission;
        if (!macroData.aiInsight && aiCache.aiInsight) macroData.aiInsight = aiCache.aiInsight;
        if (!macroData.aiScenarios && aiCache.aiScenarios) macroData.aiScenarios = aiCache.aiScenarios;
        if (!macroData.aiClockDynamics && aiCache.aiClockDynamics) macroData.aiClockDynamics = aiCache.aiClockDynamics;
        if (!macroData.aiYieldCurveDiagnosis && aiCache.aiYieldCurveDiagnosis) macroData.aiYieldCurveDiagnosis = aiCache.aiYieldCurveDiagnosis;
        if (!macroData.aiMultiAssetStrategy && aiCache.aiMultiAssetStrategy) macroData.aiMultiAssetStrategy = aiCache.aiMultiAssetStrategy;
        if (!macroData.aiStyleRotation && aiCache.aiStyleRotation) macroData.aiStyleRotation = aiCache.aiStyleRotation;
        if (!macroData.aiTailRiskAnalysis && aiCache.aiTailRiskAnalysis) macroData.aiTailRiskAnalysis = aiCache.aiTailRiskAnalysis;
      }

      return res.json(macroData);
    }
    return res.json({
      marketIndex: null,
      macro: null,
      assetAllocation: null
    });
  } catch (error) {
    console.error('Lỗi đọc macro_valuation.json:', error);
    return res.status(500).json({ error: error.message });
  }
});

/**
 * 2a. GET /api/valuation/macro/config
 * Lấy toàn bộ ngưỡng số liệu (thresholds), mô tả chu kỳ & narrative từ file cấu hình & macro JSON
 */
router.get('/valuation/macro/config', (req, res) => {
  try {
    let macroData = {};
    if (fs.existsSync(MACRO_FILE)) {
      try {
        macroData = JSON.parse(fs.readFileSync(MACRO_FILE, 'utf-8'));
      } catch {}
    }
    const aiInsight = macroData.aiInsight || {};
    return res.json({
      thresholds: MACRO_THRESHOLDS,
      narratives: MACRO_NARRATIVES,
      aiConfig: {
        enabled: AI_MACRO_CONFIG?.enabled ?? true,
        mode: 'background_pipeline',
        provider: aiInsight.provider || 'python_pipeline',
        model: aiInsight.model || 'OpenRouter / CIO Heuristic',
        hasApiKey: true,
        updatedAt: aiInsight.updatedAt || macroData.updatedAt || null,
      },
    });
  } catch (error) {
    console.error('Lỗi lấy macro config:', error);
    return res.status(500).json({ error: error.message });
  }
});

/**
 * 2a-2. POST /api/valuation/macro/ai-analysis
 * Trả về báo cáo chiến lược CIO sinh bởi Python Background Pipeline (0ms, 0 API cost).
 */
router.post('/valuation/macro/ai-analysis', asyncHandler(async (req, res) => {
  const macroData = readJsonCached(MACRO_FILE, { fallback: {} });
  return res.json(macroData.aiInsight || {
    headline: 'Chiến Lược Phân Bổ CIO Toàn Diện',
    summary: 'Dữ liệu phân tích vĩ mô được đồng bộ tự động từ Python Background Pipeline.',
    bullets: [],
  });
}));

/**
 * 2b. GET /api/valuation/macro-indicators
 * Lấy toàn bộ 10 danh mục chỉ số vĩ mô TradingEconomics từ Local JSON có đệm RAM
 */
router.get('/valuation/macro-indicators', (req, res) => {
  try {
    const data = readJsonCached(MACRO_INDICATORS_FILE, { fallback: { categories: {}, macroCore: {} } });
    return res.json(data);
  } catch (error) {
    console.error('Lỗi đọc macro_indicators.json:', error);
    return res.status(500).json({ error: error.message });
  }
});

/**
 * 2c. GET /api/valuation/dnse-ohlc
 * Proxy gọi API DNSE OHLC với in-memory caching và tự tính toán thay đổi điểm số, %
 * Query: symbol, resolution, from, to
 */
router.get('/valuation/dnse-ohlc', async (req, res) => {
  const rawSymbol = (req.query.symbol || 'VNINDEX').trim().toUpperCase();
  const resolution = (req.query.resolution || '1D').trim();
  const from = req.query.from ? String(req.query.from).trim() : '';
  const to = req.query.to ? String(req.query.to).trim() : '';

  // Ánh xạ symbol nếu là chỉ số chuyên đề dùng ETF mô phỏng
  let symbol = rawSymbol;
  let isProxy = false;
  let proxyLabel = '';

  if (rawSymbol === 'VNDIAMOND') {
    symbol = 'FUEVFVND';
    isProxy = true;
    proxyLabel = 'DCVFMVN Diamond ETF';
  } else if (rawSymbol === 'VNMIDCAP' || rawSymbol === 'VNMID') {
    symbol = 'FUEDCMID';
    isProxy = true;
    proxyLabel = 'DCVFMVN Midcap ETF';
  }

  // Phân định loại symbol: index, derivative, hay stock
  const INDEX_SYMBOLS = ['VNINDEX', 'VN30', 'VN100', 'VNXALLSHARE', 'VNDIVIDEND', 'VNMITECH', 'VN50GROWTH'];
  let type = 'stock';
  if (INDEX_SYMBOLS.includes(symbol)) {
    type = 'index';
  } else if (symbol.startsWith('VN30F')) {
    type = 'derivative';
  }

  const cacheKey = `${type}_${symbol}_${resolution}_${from}_${to}`;
  const now = Date.now();
  const cached = dnseCache.get(cacheKey);
  const ttl = resolution === '1' ? CACHE_TTL_INTRADAY : CACHE_TTL_DAILY;

  if (cached && (now - cached.timestamp < ttl)) {
    return res.json(cached.data);
  }

  try {
    const url = new URL(`https://api.dnse.com.vn/chart-api/v2/ohlcs/${type}`);
    url.searchParams.set('symbol', symbol);
    url.searchParams.set('resolution', resolution);
    if (from) url.searchParams.set('from', from);
    if (to) url.searchParams.set('to', to);

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 8000);

    const response = await fetch(url.toString(), {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)',
        'Accept': 'application/json'
      },
      signal: controller.signal
    });
    clearTimeout(timeoutId);

    if (!response.ok) {
      if (cached) return res.json(cached.data);
      return res.status(response.status).json({ error: `DNSE API trả về lỗi: ${response.statusText}` });
    }

    const json = await response.json();
    const t = json.t || [];
    const c = json.c || [];
    const h = json.h || [];
    const l = json.l || [];
    const o = json.o || [];
    const v = json.v || [];

    const n = c.length;
    let currentPrice = n > 0 ? c[n - 1] : null;
    let prevPrice = n > 1 ? c[n - 2] : currentPrice;
    let change = (currentPrice != null && prevPrice != null) ? +(currentPrice - prevPrice).toFixed(2) : 0;
    let changePercent = (prevPrice && prevPrice > 0) ? +((change / prevPrice) * 100).toFixed(2) : 0;

    const enriched = {
      symbol: rawSymbol,
      underlyingSymbol: symbol,
      isProxy,
      proxyLabel,
      type,
      resolution,
      count: n,
      summary: {
        current: currentPrice,
        prevClose: prevPrice,
        change,
        changePercent,
        open: n > 0 ? o[0] : null,
        high: h.length ? Math.max(...h) : null,
        low: l.length ? Math.min(...l) : null,
        totalVolume: v.reduce((acc, val) => acc + (val || 0), 0)
      },
      data: json
    };

    dnseCache.set(cacheKey, { timestamp: now, data: enriched });
    return res.json(enriched);
  } catch (error) {
    if (cached) return res.json(cached.data);
    console.error('Lỗi proxy DNSE OHLC:', error.message);
    return res.status(500).json({ error: error.message });
  }
});

/**
 * 2d. GET /api/valuation/market-history
 * Lấy chuỗi lịch sử định giá thị trường đa chu kỳ (Google Sheets Simply Wall St) có đệm RAM
 */
router.get('/valuation/market-history', (req, res) => {
  try {
    const data = readJsonCached(MARKET_HISTORY_FILE, { fallback: { _meta: {}, metrics: [], periods: {} } });
    return res.json(data);
  } catch (error) {
    console.error('Lỗi đọc market_valuation_history.json:', error);
    return res.status(500).json({ error: error.message });
  }
});

export default router;
