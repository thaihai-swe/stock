import crypto from 'crypto';
import 'dotenv/config';
import { getSystemConstants } from '../config/configLoader.js';

const CACHE_TTL_MS = 30 * 60 * 1000; // 30 phút
const responseCache = new Map();

const VALID_SCOPES = new Set([
  'performance_review',
  'trading_coach',
  'news_catalyst',
  'exit_strategy',
  'earnings_digest',
  'rebalance_brief',
]);

const SCOPE_PROMPTS = {
  performance_review: {
    role: 'Giám đốc quản lý danh mục đầu tư chứng khoán Việt Nam (CFA)',
    task: 'Phân tích Báo Cáo Hiệu Quả Danh Mục (TWR, XIRR, Alpha vs VN-Index/VN30, Upside/Downside Capture, Max Drawdown, Top đóng góp/kéo lùi và mức tập trung Top 5). Chỉ ra kỹ năng chọn cổ phiếu vs kỹ năng chọn thời điểm giải ngân (TWR vs XIRR), chất lượng phòng thủ và 2-3 hành động cụ thể cho kỳ tới.',
  },
  trading_coach: {
    role: 'Chuyên gia huấn luyện tâm lý & kỷ luật giao dịch (Trading Coach)',
    task: 'Phân tích thống kê Win Rate, Profit Factor, Expectancy theo chiến lược/ngành và nhật ký ghi chú các lệnh bán gần nhất. Phát hiện thiên kiến tâm lý lặp lại (chốt lãi non, gồng lỗ, FOMO, giao dịch quá mức) và đề xuất 2-3 quy tắc kỷ luật cụ thể để cải thiện kỳ vọng lợi nhuận.',
  },
  news_catalyst: {
    role: 'Chuyên viên phân tích cổ phiếu & sự kiện doanh nghiệp TTCK Việt Nam',
    task: 'Đọc danh sách tin tức 30 ngày của cổ phiếu. Tách bạch rõ đâu là Catalyst thật (tác động trực tiếp doanh thu/lợi nhuận/cổ tức/M&A), đâu là nhiễu ngắn hạn, và chỉ ra rủi ro sự kiện cần theo dõi.',
  },
  exit_strategy: {
    role: 'Chuyên gia quản trị rủi ro & chiến lược chốt lời danh mục',
    task: 'Đánh giá các vị thế đang nắm giữ dựa trên lãi/lỗ tạm tính, ngưỡng chặn lãi Trailing Stop và biên an toàn định giá (MoS). Gợi ý mã nào nên giữ tiếp theo xu hướng, mã nào nên chốt lời từng phần và mã nào cần siết kỷ luật cắt lỗ.',
  },
  earnings_digest: {
    role: 'Chuyên gia phân tích Báo cáo Tài chính (BCTC) quý TTCK Việt Nam',
    task: 'Tổng hợp nhanh bức tranh mùa BCTC quý mới nhất của danh mục và Watchlist (tăng trưởng Doanh thu/LNST YoY, biên lợi nhuận, chất lượng dòng tiền CFO/LNST). Làm nổi bật điểm sáng tăng trưởng thực chất và cảnh báo mã suy yếu.',
  },
  rebalance_brief: {
    role: 'Chuyên gia phân bổ tài sản & quản trị tương quan danh mục',
    task: 'Giải thích lý do nên tái cân bằng danh mục dựa trên ma trận tương quan giữa các mã, tỷ trọng hiện tại vs mục tiêu và các lệnh mua/bán tròn lô 100 CP đề xuất. Nêu rõ lợi ích giảm rủi ro tập trung.',
  },
};

function makeCacheKey(scope, userId, context) {
  const hash = crypto
    .createHash('sha1')
    .update(JSON.stringify(context || {}))
    .digest('hex')
    .slice(0, 12);
  return `${scope}:${userId}:${hash}`;
}

function buildHeuristicFallback(scope, context = {}) {
  const nowIso = new Date().toISOString();
  switch (scope) {
    case 'performance_review': {
      const k = context.kpis || {};
      const alpha = Number(k.alphaPct || 0);
      const xirr = k.xirrPct;
      const cagr = Number(k.cagrPct || 0);
      return {
        headline: alpha >= 0
          ? `Danh mục đang tạo Alpha dương (+${alpha}%) so với ${context.benchLabel || 'VN-Index'}`
          : `Danh mục đang kém ${context.benchLabel || 'VN-Index'} (${alpha}%), cần rà soát lại tỷ trọng`,
        bullets: [
          `Hiệu suất TWR đạt ${k.twrPct > 0 ? '+' : ''}${k.twrPct ?? 0}% (Sharpe ${k.sharpe ?? 0}, Calmar ${k.calmar ?? 0}).`,
          xirr != null
            ? (xirr >= cagr
                ? `XIRR (${xirr}%/năm) vượt CAGR (${cagr}%/năm), cho thấy nhịp giải ngân vốn bổ sung khá hợp lý.`
                : `XIRR (${xirr}%/năm) thấp hơn CAGR (${cagr}%/năm), cần hạn chế giải ngân lớn sau nhịp tăng nóng.`)
            : 'Cần thêm lịch sử dòng tiền để đối chiếu chênh lệch TWR và XIRR.',
          `Tỷ lệ bắt nhịp tăng/giảm đạt ${k.upsideCapture ?? 100}% / ${k.downsideCapture ?? 100}% với Max Drawdown ${k.maxDD ?? 0}%.`,
        ],
        actionPlan: [
          'Tiếp tục nắm giữ các mã đóng góp Alpha dương và còn biên an toàn định giá.',
          'Kiểm soát tỷ trọng Top 5 cổ phiếu lớn nhất để tránh rủi ro tập trung đơn lẻ.',
        ],
        riskAlert: Math.abs(k.maxDD || 0) > 15
          ? 'Mức sụt giảm từ đỉnh (Max DD) trên 15%, nên nâng kỷ luật chặn lãi.'
          : 'Mức sụt giảm trong vùng kiểm soát tốt.',
        provider: 'offline-heuristic-engine',
        model: 'heuristic-v1',
        updatedAt: nowIso,
      };
    }
    case 'trading_coach': {
      const wr = Number(context.winRate || 0);
      const pf = Number(context.profitFactor || 0);
      return {
        headline: pf >= 1.5
          ? `Hệ thống giao dịch có lợi thế thống kê tốt (Profit Factor ${pf})`
          : `Kỷ luật giao dịch cần tối ưu thêm (Win Rate ${wr}%, Profit Factor ${pf})`,
        bullets: [
          `Tổng số lệnh đã chốt: ${context.totalTrades || 0} lệnh với tỷ lệ thắng ${wr}%.`,
          context.bestTag ? `Nhóm chiến lược hiệu quả nhất: ${context.bestTag}.` : 'Nên gắn thẻ chiến lược (Tag) đầy đủ để đo lường lợi thế từng phương pháp.',
          context.worstTag ? `Nhóm cần rà soát lại: ${context.worstTag}.` : 'Duy trì tỷ lệ R:R tối thiểu 1.5:1 để bù đắp các lệnh dừng lỗ.',
        ],
        actionPlan: [
          'Ghi chú ngắn lý do mua/bán ở mọi lệnh để AI nhận diện mẫu hình tâm lý chính xác hơn.',
          'Tập trung vốn vào 1–2 chiến lược có Expectancy dương bền vững.',
        ],
        riskAlert: pf < 1 ? 'Profit Factor < 1.0: Tổng lỗ lớn hơn tổng lãi, cần siết điểm cắt lỗ ngay.' : '',
        provider: 'offline-heuristic-engine',
        model: 'heuristic-v1',
        updatedAt: nowIso,
      };
    }
    case 'news_catalyst': {
      const count = context.totalArticles || 0;
      const score = Number(context.sentimentScore || 0);
      return {
        headline: `${context.symbol || 'Cổ phiếu'}: Ghi nhận ${count} tin tức trong 30 ngày (Điểm tâm lý ${score > 0 ? '+' : ''}${score})`,
        bullets: [
          score >= 15 ? 'Luồng tin tức nghiêng về tích cực, hỗ trợ tâm lý ngắn hạn.' : score <= -15 ? 'Luồng tin tức xuất hiện tín hiệu thận trọng/tiêu cực cần kiểm chứng.' : 'Luồng tin tức ở trạng thái trung tính, chưa có biến cố đột biến.',
          'Đối chiếu tin tức doanh thu/lợi nhuận trực tiếp với BCTC quý gần nhất để lọc nhiễu.',
        ],
        actionPlan: [
          'Ưu tiên theo dõi các tin về KQKD, chia cổ tức, mở rộng công suất hoặc giao dịch cổ đông nội bộ.',
        ],
        riskAlert: score <= -20 ? 'Cảnh báo tâm lý tin tức tiêu cực — thận trọng trước khi gia tăng tỷ trọng.' : '',
        provider: 'offline-heuristic-engine',
        model: 'heuristic-v1',
        updatedAt: nowIso,
      };
    }
    case 'exit_strategy': {
      return {
        headline: `Rà soát bảo vệ lợi nhuận cho ${context.positionsCount || 0} vị thế đang nắm giữ`,
        bullets: [
          `Có ${context.highProfitCount || 0} mã đang lãi tốt cần theo dõi ngưỡng Trailing Stop để khóa thành quả.`,
          `Có ${context.drawdownCount || 0} mã đang âm cần kiểm tra lại luận điểm đầu tư cơ bản và ngưỡng cắt lỗ.`,
        ],
        actionPlan: [
          'Với mã đã tăng vượt giá trị nội tại (MoS âm), cân nhắc chốt lời từng phần 20–30%.',
          'Nâng dần điểm chặn lãi theo đường xu hướng thay vì bán toàn bộ quá sớm.',
        ],
        riskAlert: context.drawdownCount > 0 ? 'Tránh bình quân giá xuống với các mã gãy xu hướng và suy giảm KQKD.' : '',
        provider: 'offline-heuristic-engine',
        model: 'heuristic-v1',
        updatedAt: nowIso,
      };
    }
    case 'earnings_digest': {
      return {
        headline: `Tổng hợp mùa BCTC cho ${context.totalScanned || 0} mã trong Danh mục & Watchlist`,
        bullets: [
          context.topGrowers?.length ? `Nhóm tăng trưởng nổi bật: ${context.topGrowers.join(', ')}.` : 'Đang cập nhật bảng xếp hạng tăng trưởng lợi nhuận quý mới nhất.',
          context.weakSpots?.length ? `Nhóm cần lưu ý suy giảm: ${context.weakSpots.join(', ')}.` : 'Chưa phát hiện mã suy giảm nghiêm trọng về dòng tiền.',
        ],
        actionPlan: [
          'Ưu tiên nắm giữ doanh nghiệp có cả Doanh thu, LNST CĐ mẹ tăng trưởng và CFO/LNST > 0.8.',
        ],
        riskAlert: '',
        provider: 'offline-heuristic-engine',
        model: 'heuristic-v1',
        updatedAt: nowIso,
      };
    }
    case 'rebalance_brief':
    default: {
      return {
        headline: 'Tóm tắt chiến lược tái cân bằng tỷ trọng & giảm tương quan danh mục',
        bullets: [
          `Đang phân tích ${context.holdingsCount || 0} mã với tỷ trọng tiền mặt ${context.cashPct ?? 0}%.`,
          context.highCorrCount > 0
            ? `Phát hiện ${context.highCorrCount} cặp cổ phiếu có tương quan cao (> 0.7), dễ biến động cùng chiều khi thị trường giảm.`
            : 'Mức độ tương quan giữa các mã trong danh mục khá cân bằng.',
        ],
        actionPlan: [
          'Thực hiện tái cân bằng dần theo lô tròn 100 CP để tối ưu phí giao dịch và thuế.',
        ],
        riskAlert: context.highCorrCount >= 3 ? 'Rủi ro đồng pha cao giữa nhiều mã trong danh mục.' : '',
        provider: 'offline-heuristic-engine',
        model: 'heuristic-v1',
        updatedAt: nowIso,
      };
    }
  }
}

function parseJsonFromText(rawText) {
  if (!rawText || typeof rawText !== 'string') return null;
  // Loại bỏ thẻ <think>...</think> từ các model reasoning (DeepSeek R1, Nemotron...)
  const cleaned = rawText.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
  const fenced = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : cleaned;
  try {
    return JSON.parse(candidate);
  } catch {
    const start = candidate.indexOf('{');
    const end = candidate.lastIndexOf('}');
    if (start !== -1 && end > start) {
      try {
        return JSON.parse(candidate.slice(start, end + 1));
      } catch {
        return null;
      }
    }
    return null;
  }
}

function buildFallbackModels(primaryModel) {
  const customFallbacks = String(process.env.OPENROUTER_FALLBACK_MODELS || '')
    .split(',')
    .map(s => s.trim())
    .filter(Boolean);

  const defaults = [
    'deepseek/deepseek-chat',
    'google/gemini-2.0-flash-001',
    'openai/gpt-4o-mini',
  ];

  const ordered = [primaryModel, ...customFallbacks, ...defaults].filter(Boolean);
  return Array.from(new Set(ordered)).slice(0, 3);
}

function withFallbackMeta(fallbackObj, reason, hint) {
  return {
    ...fallbackObj,
    fallbackReason: reason,
    fallbackHint: hint,
  };
}

/**
 * Gọi OpenRouter AI cho 1 trong 6 phân hệ Copilot (có cache 30p + fallback Heuristic 0ms).
 */
export async function generateAiCopilotInsight({ scope, context = {}, userId = 'demo', force = false }) {
  if (!VALID_SCOPES.has(scope)) {
    throw new Error(`Scope AI không hợp lệ: ${scope}`);
  }

  const cacheKey = makeCacheKey(scope, userId, context);
  if (!force && responseCache.has(cacheKey)) {
    const cached = responseCache.get(cacheKey);
    if (Date.now() - cached.ts < CACHE_TTL_MS) {
      return { ...cached.data, fromCache: true };
    }
    responseCache.delete(cacheKey);
  }

  const apiKey = (process.env.OPENROUTER_API_KEY || '').trim();
  if (!apiKey) {
    return withFallbackMeta(
      buildHeuristicFallback(scope, context),
      'missing_api_key',
      'Server chưa có biến môi trường OPENROUTER_API_KEY (hãy thêm trong Vercel Settings → Environment Variables).'
    );
  }

  const sysCfg = getSystemConstants();
  const baseUrl = (process.env.OPENROUTER_BASE_URL || 'https://openrouter.ai/api/v1').trim().replace(/\/+$/, '');
  const primaryModel = (
    process.env.OPENROUTER_MODEL ||
    process.env.AI_MODEL ||
    sysCfg?.macro?.aiMacroConfig?.model ||
    'deepseek/deepseek-chat'
  ).trim();
  const candidateModels = buildFallbackModels(primaryModel);
  const promptSpec = SCOPE_PROMPTS[scope];

  const systemPrompt = `Bạn là ${promptSpec.role}. Trả lời bằng tiếng Việt chuyên nghiệp, súc tích, thực chiến, bám sát số liệu đầu vào và tuyệt đối không bịa số.
CHỈ trả về duy nhất một JSON object hợp lệ (không thêm markdown code fence) theo đúng schema:
{
  "headline": "1 câu kết luận sắc nét nhất (tối đa 22 từ)",
  "bullets": ["3 ý phân tích định lượng kết hợp định tính ngắn gọn, rõ ràng"],
  "actionPlan": ["2-3 hành động cụ thể nhà đầu tư nên làm tiếp theo"],
  "riskAlert": "1 câu cảnh báo rủi ro quan trọng nhất (hoặc chuỗi rỗng nếu không có)"
}`;

  const userPrompt = `Nhiệm vụ: ${promptSpec.task}\n\nDữ liệu thực tế (JSON):\n${JSON.stringify(context).slice(0, 6000)}`;

  let lastReason = 'openrouter_unavailable';
  let lastHint = 'Không thể nhận phản hồi hợp lệ từ OpenRouter.';

  for (const model of candidateModels) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 14000);
    try {
      const resp = await fetch(`${baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
          'HTTP-Referer': process.env.OPENROUTER_SITE_URL || 'https://stock-manager.app',
          'X-Title': process.env.OPENROUTER_APP_NAME || 'Stock Portfolio Manager AI Copilot',
        },
        body: JSON.stringify({
          model,
          temperature: 0.25,
          max_tokens: 800,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt },
          ],
        }),
        signal: controller.signal,
      });
      clearTimeout(timeout);

      if (!resp.ok) {
        const errText = await resp.text().catch(() => '');
        console.warn(`[aiCopilotService] OpenRouter HTTP ${resp.status} (${model}) for ${scope}: ${errText.slice(0, 180)}`);
        lastReason = `openrouter_http_${resp.status}`;
        if (resp.status === 401) {
          lastHint = 'OPENROUTER_API_KEY không hợp lệ hoặc đã bị thu hồi (HTTP 401).';
          break;
        }
        if (resp.status === 402) {
          lastHint = 'Tài khoản OpenRouter hết credit (HTTP 402).';
        } else if (resp.status === 429) {
          lastHint = `Model ${model} bị giới hạn tần suất (HTTP 429).`;
        } else {
          lastHint = `OpenRouter trả lỗi HTTP ${resp.status} với model ${model}.`;
        }
        continue;
      }

      const json = await resp.json();
      const msg = json?.choices?.[0]?.message || {};
      const rawContent = msg.content || msg.reasoning || msg.reasoning_content || '';
      const parsed = parseJsonFromText(rawContent);

      if (!parsed || !parsed.headline) {
        console.warn(`[aiCopilotService] JSON parse failed for ${model} (${scope})`);
        lastReason = 'invalid_json_response';
        lastHint = `Model ${model} không trả về đúng định dạng JSON.`;
        continue;
      }

      const result = {
        headline: String(parsed.headline),
        bullets: Array.isArray(parsed.bullets) ? parsed.bullets.map(String).slice(0, 4) : [],
        actionPlan: Array.isArray(parsed.actionPlan) ? parsed.actionPlan.map(String).slice(0, 3) : [],
        riskAlert: parsed.riskAlert ? String(parsed.riskAlert) : '',
        provider: 'openrouter',
        model,
        updatedAt: new Date().toISOString(),
        fromCache: false,
      };

      responseCache.set(cacheKey, { ts: Date.now(), data: result });
      return result;
    } catch (err) {
      clearTimeout(timeout);
      console.warn(`[aiCopilotService] Error (${model}) cho ${scope}: ${err.message}`);
      lastReason = err.name === 'AbortError' ? 'timeout' : 'network_error';
      lastHint = err.name === 'AbortError'
        ? `Model ${model} phản hồi quá thời gian chờ (timeout).`
        : `Lỗi kết nối tới OpenRouter: ${err.message}`;
    }
  }

  return withFallbackMeta(buildHeuristicFallback(scope, context), lastReason, lastHint);
}
