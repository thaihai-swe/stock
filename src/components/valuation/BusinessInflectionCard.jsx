import React, { useMemo } from 'react';
import { detectBusinessInflection } from '../../utils/inflectionPointDetector.js';
import { formatBn } from '../../utils/format.js';

const STAGE_STYLES = {
  emerald: {
    box: 'bg-emerald-50/80 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/70',
    badge: 'bg-emerald-600 text-white',
    bar: 'bg-emerald-500',
    text: 'text-emerald-900 dark:text-emerald-200',
  },
  indigo: {
    box: 'bg-indigo-50/80 dark:bg-indigo-950/30 border-indigo-200 dark:border-indigo-800/70',
    badge: 'bg-indigo-600 text-white',
    bar: 'bg-indigo-500',
    text: 'text-indigo-900 dark:text-indigo-200',
  },
  blue: {
    box: 'bg-blue-50/80 dark:bg-blue-950/30 border-blue-200 dark:border-blue-800/70',
    badge: 'bg-blue-600 text-white',
    bar: 'bg-blue-500',
    text: 'text-blue-900 dark:text-blue-200',
  },
  rose: {
    box: 'bg-rose-50/80 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800/70',
    badge: 'bg-rose-600 text-white',
    bar: 'bg-rose-500',
    text: 'text-rose-950 dark:text-rose-200',
  },
};

const SIGNAL_STYLES = {
  STRONG: {
    card: 'bg-emerald-50/60 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-900/60',
    badge: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-200',
  },
  WATCH: {
    card: 'bg-indigo-50/60 dark:bg-indigo-950/20 border-indigo-200 dark:border-indigo-900/60',
    badge: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-900/60 dark:text-indigo-200',
  },
  NEUTRAL: {
    card: 'bg-gray-50/80 dark:bg-slate-800/50 border-gray-200/80 dark:border-slate-700/80',
    badge: 'bg-slate-200/80 text-slate-700 dark:bg-slate-700 dark:text-slate-300',
  },
  NEGATIVE: {
    card: 'bg-rose-50/60 dark:bg-rose-950/20 border-rose-200 dark:border-rose-900/60',
    badge: 'bg-rose-100 text-rose-800 dark:bg-rose-900/60 dark:text-rose-200',
  },
};

export default function BusinessInflectionCard({ financials, symbol }) {
  const result = useMemo(() => detectBusinessInflection(financials), [financials]);

  if (!result.hasData) {
    return (
      <div className="p-6 text-center text-xs text-gray-500 dark:text-slate-400">
        {result.reason || 'Chưa đủ dữ liệu nhiều quý để quét điểm uốn kinh doanh.'}
      </div>
    );
  }

  const stageStyle = STAGE_STYLES[result.stage.color] || STAGE_STYLES.blue;

  return (
    <div className="space-y-5">
      {/* 1. HERO SCORE & GIAI ĐOẠN CHU KỲ */}
      <div className={`p-4 sm:p-5 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${stageStyle.box}`}>
        <div className="space-y-1.5 flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className={`text-[11px] font-extrabold px-2.5 py-0.5 rounded-full uppercase ${stageStyle.badge}`}>
              {result.stage.label}
            </span>
            <span className="text-xs font-bold text-gray-600 dark:text-slate-300">
              {symbol} · Kỳ mới nhất: {result.latestPeriod} ({result.seriesMode === 'quarterly' ? 'Chuỗi Quý' : 'Chuỗi Năm'})
            </span>
          </div>
          <p className={`text-xs sm:text-sm font-bold leading-relaxed ${stageStyle.text}`}>
            {result.stage.summary}
          </p>
        </div>

        <div className="shrink-0 bg-white/90 dark:bg-slate-900/80 px-4 py-3 rounded-2xl border border-gray-200/70 dark:border-slate-700 text-center min-w-[130px]">
          <div className="text-[10px] font-bold uppercase text-gray-400">Điểm Điểm Uốn</div>
          <div className="text-2xl font-black text-gray-900 dark:text-white leading-tight mt-0.5">
            {result.totalScore}<span className="text-xs font-bold text-gray-400">/100</span>
          </div>
          <div className="h-1.5 w-full bg-gray-200 dark:bg-slate-700 rounded-full overflow-hidden mt-1.5">
            <div className={`h-full rounded-full ${stageStyle.bar}`} style={{ width: `${result.totalScore}%` }} />
          </div>
        </div>
      </div>

      {/* 2. MA TRẬN 4 TÍN HIỆU ĐIỂM UỐN KINH ĐIỂN (2x2) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {result.signals.map(sig => {
          const st = SIGNAL_STYLES[sig.status] || SIGNAL_STYLES.NEUTRAL;
          return (
            <div key={sig.id} className={`p-4 rounded-2xl border space-y-2 ${st.card}`}>
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-lg">{sig.icon}</span>
                  <h4 className="text-xs sm:text-sm font-extrabold text-gray-900 dark:text-slate-100">
                    {sig.title}
                  </h4>
                </div>
                <span className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full whitespace-nowrap ${st.badge}`}>
                  {sig.statusLabel}
                </span>
              </div>

              <div className="inline-block text-[11px] font-extrabold px-2.5 py-1 rounded-xl bg-white/80 dark:bg-slate-900/70 border border-gray-200/70 dark:border-slate-700 text-indigo-700 dark:text-indigo-300">
                {sig.metricText}
              </div>

              <p className="text-xs text-gray-600 dark:text-slate-300 leading-relaxed">
                {sig.detail}
              </p>
            </div>
          );
        })}
      </div>

      {/* 3. QUỸ ĐẠO 4–6 KỲ GẦN NHẤT ĐỂ XÁC NHẬN TẠO ĐÁY */}
      {result.timeline.length > 0 && (
        <div className="overflow-x-auto rounded-2xl border border-gray-100 dark:border-slate-800">
          <table className="w-full text-xs">
            <thead className="bg-gray-50 dark:bg-slate-800/80 text-gray-500 dark:text-slate-400 text-[10px] uppercase">
              <tr>
                <th className="text-left px-3 py-2">Chỉ Tiêu Quỹ Đạo</th>
                {result.timeline.map(pt => (
                  <th key={pt.period} className="text-right px-3 py-2 font-extrabold">
                    {pt.period}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-slate-800">
              <tr>
                <td className="px-3 py-2 font-bold text-gray-700 dark:text-slate-300">Doanh thu thuần</td>
                {result.timeline.map(pt => (
                  <td key={pt.period} className="px-3 py-2 text-right font-semibold text-gray-800 dark:text-slate-200">
                    {pt.revenue > 0 ? formatBn(pt.revenue) : '—'}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="px-3 py-2 font-bold text-gray-700 dark:text-slate-300">LNST CĐ Mẹ</td>
                {result.timeline.map(pt => (
                  <td key={pt.period} className="px-3 py-2 text-right font-extrabold text-indigo-600 dark:text-indigo-400">
                    {formatBn(pt.netIncome)}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="px-3 py-2 font-bold text-gray-700 dark:text-slate-300">
                  {result.isBank ? 'Biên LN Ròng' : 'Biên LN Gộp'}
                </td>
                {result.timeline.map(pt => (
                  <td key={pt.period} className="px-3 py-2 text-right font-bold text-emerald-600 dark:text-emerald-400">
                    {pt.marginPct !== null ? `${pt.marginPct}%` : '—'}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
