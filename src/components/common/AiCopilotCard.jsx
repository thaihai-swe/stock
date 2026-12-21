import { useEffect, useState } from 'react';
import { requestAiCopilot } from '../../utils/api.js';
import IntelligenceBadge from './IntelligenceBadge.jsx';

/**
 * Thẻ AI Copilot dùng chung cho các phân hệ phân tích (P1/P2/P3).
 * Hỗ trợ kích hoạt on-demand, lưu cache localStorage theo scope & entityKey,
 * và tự động hiển thị badge AI / Heuristic (khi offline).
 */
export default function AiCopilotCard({
  scope,
  entityKey = 'default',
  title = 'Trợ Lý Phân Tích AI',
  subtitle = 'Tổng hợp định lượng kết hợp phân tích ngữ cảnh & đề xuất hành động',
  buttonLabel = 'Phân tích bằng AI',
  buildContext,
  compact = false,
}) {
  const storageKey = `stock_ai_copilot_${scope}_${entityKey}`;

  const [insight, setInsight] = useState(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Đổi entityKey (vd đổi mã cổ phiếu ở NewsSentimentCard) thì nạp lại cache tương ứng
  useEffect(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      setInsight(saved ? JSON.parse(saved) : null);
    } catch {
      setInsight(null);
    }
    setError('');
  }, [storageKey]);

  const handleAnalyze = async (force = false) => {
    setLoading(true);
    setError('');
    try {
      const context = typeof buildContext === 'function' ? buildContext() : (buildContext || {});
      const res = await requestAiCopilot({ scope, context, force });
      if (res?.data) {
        setInsight(res.data);
        try {
          localStorage.setItem(storageKey, JSON.stringify(res.data));
        } catch {}
      }
    } catch (err) {
      setError(err.message || 'Không thể kết nối AI Copilot lúc này.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className={`rounded-2xl border border-indigo-200/70 dark:border-indigo-900/50 bg-gradient-to-br from-indigo-50/60 via-white to-slate-50/40 dark:from-indigo-950/30 dark:via-slate-900 dark:to-slate-900 ${compact ? 'p-3.5 sm:p-4' : 'p-4 sm:p-5'} space-y-3`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
              <span>✨</span>
              <span>{title}</span>
            </span>
            {insight && (
              <IntelligenceBadge
                source={insight}
                provider={insight.provider}
                size="xs"
              />
            )}
          </div>
          {!insight && (
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{subtitle}</p>
          )}
        </div>

        <button
          type="button"
          onClick={() => handleAnalyze(Boolean(insight))}
          disabled={loading}
          className="px-3 py-1.5 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs transition-all cursor-pointer disabled:opacity-50 flex items-center gap-1.5 shrink-0"
        >
          <span className={loading ? 'animate-spin' : ''}>{loading ? '⏳' : (insight ? '🔄' : '✨')}</span>
          <span>{loading ? 'Đang phân tích...' : (insight ? 'Làm mới AI' : buttonLabel)}</span>
        </button>
      </div>

      {error && (
        <div className="text-xs text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/50 rounded-xl px-3 py-2">
          {error}
        </div>
      )}

      {insight && (
        <div className="space-y-2.5 text-xs">
          <div className="font-bold text-sm text-indigo-900 dark:text-indigo-200 leading-snug">
            {insight.headline}
          </div>

          {Array.isArray(insight.bullets) && insight.bullets.length > 0 && (
            <ul className="space-y-1.5 text-slate-700 dark:text-slate-300 leading-relaxed">
              {insight.bullets.map((b, i) => (
                <li key={i} className="flex items-start gap-2">
                  <span className="text-indigo-500 font-bold mt-0.5">•</span>
                  <span>{b}</span>
                </li>
              ))}
            </ul>
          )}

          {Array.isArray(insight.actionPlan) && insight.actionPlan.length > 0 && (
            <div className="p-3 rounded-xl bg-white/80 dark:bg-slate-800/60 border border-indigo-100 dark:border-indigo-900/40 space-y-1">
              <div className="font-bold text-[11px] uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                Đề xuất hành động
              </div>
              {insight.actionPlan.map((act, i) => (
                <div key={i} className="text-slate-700 dark:text-slate-200 flex items-start gap-1.5">
                  <span className="text-emerald-500 font-bold">→</span>
                  <span>{act}</span>
                </div>
              ))}
            </div>
          )}

          {insight.riskAlert && (
            <div className="p-2.5 rounded-xl bg-amber-50/90 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-800/40 text-amber-800 dark:text-amber-300 font-medium">
              ⚠️ {insight.riskAlert}
            </div>
          )}

          {insight.fallbackHint && insight.provider === 'offline-heuristic-engine' && (
            <div className="p-2.5 rounded-xl bg-slate-100/90 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-[11px] text-slate-600 dark:text-slate-300">
              ℹ️ <b>Đang chạy chế độ dự phòng (H):</b> {insight.fallbackHint}
            </div>
          )}

          {insight.updatedAt && (
            <div className="text-[11px] text-slate-400 dark:text-slate-500 text-right">
              Cập nhật lúc {new Date(insight.updatedAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}
              {insight.model ? ` · ${insight.model}` : ''}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
