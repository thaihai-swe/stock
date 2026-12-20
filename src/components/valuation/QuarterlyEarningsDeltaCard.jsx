import React, { useMemo, useState } from 'react';
import { analyzeEarningsDelta } from '../../utils/earningsDeltaAnalyzer.js';
import { formatBn } from '../../utils/format.js';

const VERDICT_STYLES = {
  emerald: {
    box: 'bg-emerald-50/80 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/70',
    badge: 'bg-emerald-600 text-white',
    title: 'text-emerald-900 dark:text-emerald-200',
  },
  blue: {
    box: 'bg-blue-50/80 dark:bg-blue-950/30 border-blue-200 dark:border-blue-800/70',
    badge: 'bg-blue-600 text-white',
    title: 'text-blue-900 dark:text-blue-200',
  },
  amber: {
    box: 'bg-amber-50/80 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800/70',
    badge: 'bg-amber-500 text-white',
    title: 'text-amber-950 dark:text-amber-200',
  },
  rose: {
    box: 'bg-rose-50/80 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800/70',
    badge: 'bg-rose-600 text-white',
    title: 'text-rose-950 dark:text-rose-200',
  },
};

const ANOMALY_STYLES = {
  CRITICAL: {
    card: 'bg-rose-50/70 dark:bg-rose-950/25 border-rose-200 dark:border-rose-900/60',
    badge: 'bg-rose-100 text-rose-800 dark:bg-rose-900/60 dark:text-rose-200',
  },
  WARNING: {
    card: 'bg-amber-50/70 dark:bg-amber-950/25 border-amber-200 dark:border-amber-900/60',
    badge: 'bg-amber-100 text-amber-800 dark:bg-amber-900/60 dark:text-amber-200',
  },
  POSITIVE: {
    card: 'bg-emerald-50/70 dark:bg-emerald-950/25 border-emerald-200 dark:border-emerald-900/60',
    badge: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-200',
  },
  INFO: {
    card: 'bg-indigo-50/70 dark:bg-indigo-950/25 border-indigo-200 dark:border-indigo-900/60',
    badge: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-900/60 dark:text-indigo-200',
  },
};

function DeltaBadge({ pct, sentiment }) {
  if (pct === null || pct === undefined) {
    return <span className="text-[11px] font-semibold text-gray-400">—</span>;
  }
  const colorClass =
    sentiment === 'POSITIVE'
      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-300'
      : sentiment === 'NEGATIVE'
        ? 'bg-rose-100 text-rose-800 dark:bg-rose-950/80 dark:text-rose-300'
        : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300';

  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-extrabold ${colorClass}`}>
      {pct > 0 ? `+${pct}%` : `${pct}%`}
    </span>
  );
}

export default function QuarterlyEarningsDeltaCard({ financials, symbol }) {
  const [compareMode, setCompareMode] = useState('yoy'); // 'yoy' | 'qoq'
  const [selectedPeriod, setSelectedPeriod] = useState('');

  const analysis = useMemo(
    () => analyzeEarningsDelta(financials, { compareMode, targetPeriod: selectedPeriod }),
    [financials, compareMode, selectedPeriod]
  );

  if (!analysis.hasData) {
    return (
      <div className="p-6 text-center text-xs text-gray-500 dark:text-slate-400">
        {analysis.reason || 'Chưa đủ dữ liệu nhiều kỳ để soi biến động BCTC.'}
      </div>
    );
  }

  const verdictStyle = VERDICT_STYLES[analysis.verdict.color] || VERDICT_STYLES.blue;
  const { revenue, netIncome, margin, debtOrCash } = analysis.kpis;
  const maxAbsMover = Math.max(
    25,
    ...analysis.topMovers.map(m => Math.abs(m.deltaPct || 0))
  );

  return (
    <div className="space-y-5">
      {/* 1. THANH ĐIỀU KHIỂN KỲ ĐỐI CHIẾU (YoY vs QoQ + CHỌN QUÝ) */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-xs font-extrabold px-3 py-1 rounded-xl bg-indigo-100 text-indigo-800 dark:bg-indigo-950/70 dark:text-indigo-300">
            {symbol}: {analysis.currentPeriod} vs {analysis.baselinePeriod}
          </span>
          <span className="text-[11px] font-semibold text-gray-500 dark:text-slate-400">
            {analysis.seriesMode === 'yearly'
              ? 'Đối chiếu theo Năm (YoY)'
              : analysis.compareMode === 'yoy'
                ? 'So với cùng kỳ năm trước (YoY)'
                : 'So với quý liền trước (QoQ)'}
          </span>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {analysis.seriesMode === 'quarterly' && (
            <div className="inline-flex p-1 rounded-xl bg-gray-100 dark:bg-slate-800 border border-gray-200/80 dark:border-slate-700 text-xs font-bold">
              <button
                type="button"
                disabled={!analysis.hasYoYForCurrent}
                onClick={() => setCompareMode('yoy')}
                title={!analysis.hasYoYForCurrent ? 'Chưa có dữ liệu quý cùng kỳ năm trước trong kho' : 'So sánh cùng kỳ năm trước'}
                className={`px-3 py-1 rounded-lg transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                  analysis.compareMode === 'yoy'
                    ? 'bg-indigo-600 text-white shadow-2xs'
                    : 'text-gray-600 dark:text-slate-300 hover:text-gray-900 dark:hover:text-white'
                }`}
              >
                YoY
              </button>
              <button
                type="button"
                onClick={() => setCompareMode('qoq')}
                className={`px-3 py-1 rounded-lg transition-all cursor-pointer ${
                  analysis.compareMode === 'qoq'
                    ? 'bg-indigo-600 text-white shadow-2xs'
                    : 'text-gray-600 dark:text-slate-300 hover:text-gray-900 dark:hover:text-white'
                }`}
              >
                QoQ
              </button>
            </div>
          )}

          {analysis.availablePeriods.length > 1 && (
            <select
              value={analysis.currentPeriod}
              onChange={e => setSelectedPeriod(e.target.value)}
              className="text-xs font-bold bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-gray-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer"
            >
              {analysis.availablePeriods.map(p => (
                <option key={p} value={p}>Kỳ {p}</option>
              ))}
            </select>
          )}
        </div>
      </div>

      {/* 2. BANNER KẾT LUẬN 30 GIÂY */}
      <div className={`p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${verdictStyle.box}`}>
        <div className="space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className={`text-[11px] font-extrabold px-2.5 py-0.5 rounded-full uppercase tracking-wide ${verdictStyle.badge}`}>
              {analysis.verdict.label}
            </span>
            <span className={`text-xs sm:text-sm font-bold ${verdictStyle.title}`}>
              {analysis.verdict.summary}
            </span>
          </div>
        </div>
      </div>

      {/* 3. LƯỚI 4 TRỤ CỘT BIẾN ĐỘNG NHANH (4-PILLAR KPI STRIP) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {/* Doanh thu thuần */}
        <div className="p-3.5 rounded-2xl bg-gray-50/90 dark:bg-slate-800/60 border border-gray-200/70 dark:border-slate-700/80">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-gray-500 dark:text-slate-400 uppercase">Doanh Thu Thuần</span>
            <DeltaBadge pct={revenue.deltaPct} sentiment={revenue.sentiment} />
          </div>
          <div className="text-lg font-extrabold text-gray-900 dark:text-white mt-1.5">
            {formatBn(revenue.currVal)}
          </div>
          <div className="text-[11px] text-gray-400 dark:text-slate-500 mt-0.5">
            Kỳ trước: {formatBn(revenue.prevVal)} ({revenue.deltaAbs >= 0 ? '+' : ''}{formatBn(revenue.deltaAbs)})
          </div>
        </div>

        {/* LNST Cổ đông Công ty mẹ */}
        <div className="p-3.5 rounded-2xl bg-gray-50/90 dark:bg-slate-800/60 border border-gray-200/70 dark:border-slate-700/80">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-gray-500 dark:text-slate-400 uppercase">LNST Cổ Đông Mẹ</span>
            <DeltaBadge pct={netIncome.deltaPct} sentiment={netIncome.sentiment} />
          </div>
          <div className="text-lg font-extrabold text-gray-900 dark:text-white mt-1.5">
            {formatBn(netIncome.currVal)}
          </div>
          <div className="text-[11px] text-gray-400 dark:text-slate-500 mt-0.5">
            Kỳ trước: {formatBn(netIncome.prevVal)} ({netIncome.deltaAbs >= 0 ? '+' : ''}{formatBn(netIncome.deltaAbs)})
          </div>
        </div>

        {/* Biên Lãi Gộp / Ròng (bps) */}
        <div className="p-3.5 rounded-2xl bg-gray-50/90 dark:bg-slate-800/60 border border-gray-200/70 dark:border-slate-700/80">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-gray-500 dark:text-slate-400 uppercase">{margin.label}</span>
            {margin.bps !== null ? (
              <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-extrabold ${
                margin.bps > 20
                  ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-300'
                  : margin.bps < -20
                    ? 'bg-rose-100 text-rose-800 dark:bg-rose-950/80 dark:text-rose-300'
                    : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
              }`}>
                {margin.bps > 0 ? `+${margin.bps}` : margin.bps} bps
              </span>
            ) : (
              <span className="text-[11px] text-gray-400">—</span>
            )}
          </div>
          <div className="text-lg font-extrabold text-gray-900 dark:text-white mt-1.5">
            {margin.currVal !== null ? `${margin.currVal}%` : '—'}
          </div>
          <div className="text-[11px] text-gray-400 dark:text-slate-500 mt-0.5">
            Kỳ trước: {margin.prevVal !== null ? `${margin.prevVal}%` : '—'}
          </div>
        </div>

        {/* Nợ vay hoặc Tiền mặt */}
        <div className="p-3.5 rounded-2xl bg-gray-50/90 dark:bg-slate-800/60 border border-gray-200/70 dark:border-slate-700/80">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-gray-500 dark:text-slate-400 uppercase truncate">
              {debtOrCash.label}
            </span>
            <DeltaBadge pct={debtOrCash.deltaPct} sentiment={debtOrCash.sentiment} />
          </div>
          <div className="text-lg font-extrabold text-gray-900 dark:text-white mt-1.5">
            {formatBn(debtOrCash.currVal)}
          </div>
          <div className="text-[11px] text-gray-400 dark:text-slate-500 mt-0.5">
            Kỳ trước: {formatBn(debtOrCash.prevVal)} ({debtOrCash.deltaAbs >= 0 ? '+' : ''}{formatBn(debtOrCash.deltaAbs)})
          </div>
        </div>
      </div>

      {/* 4. THÂN 2 CỘT: CẢNH BÁO BẤT THƯỜNG (TRÁI) & TOP 6 BIẾN ĐỘNG MẠNH NHẤT (PHẢI) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* CỘT TRÁI: PHÁT HIỆN BẤT THƯỜNG & PHÂN KỲ */}
        <div className="lg:col-span-6 space-y-2.5">
          <h4 className="text-xs font-extrabold uppercase tracking-wider text-gray-700 dark:text-slate-300 flex items-center gap-1.5">
            <span>🔎</span> Tín Hiệu Bất Thường & Phân Kỳ ({analysis.anomalies.length})
          </h4>

          {analysis.anomalies.length === 0 ? (
            <div className="p-4 rounded-2xl bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-200/80 dark:border-emerald-900/50 text-xs text-emerald-800 dark:text-emerald-300 flex items-start gap-2.5">
              <span className="text-base">✅</span>
              <div>
                <div className="font-bold">Không phát hiện phân kỳ bất thường đáng lo ngại</div>
                <p className="text-[11px] opacity-85 mt-0.5">
                  Các mối tương quan giữa Doanh thu, Lợi nhuận, Phải thu, Tồn kho và Lãi vay đang vận động đồng pha trong kỳ {analysis.currentPeriod}.
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-2.5">
              {analysis.anomalies.map(item => {
                const st = ANOMALY_STYLES[item.severity] || ANOMALY_STYLES.INFO;
                return (
                  <div key={item.id} className={`p-3.5 rounded-2xl border space-y-1.5 ${st.card}`}>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span>{item.icon}</span>
                      <span className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full uppercase ${st.badge}`}>
                        {item.badge}
                      </span>
                    </div>
                    <div className="text-xs font-extrabold text-gray-900 dark:text-slate-100">
                      {item.title}
                    </div>
                    <p className="text-[11px] text-gray-600 dark:text-slate-300 leading-relaxed">
                      {item.detail}
                    </p>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* CỘT PHẢI: TOP 6 CHỈ TIÊU BIẾN ĐỘNG MẠNH NHẤT */}
        <div className="lg:col-span-6 space-y-2.5">
          <h4 className="text-xs font-extrabold uppercase tracking-wider text-gray-700 dark:text-slate-300 flex items-center gap-1.5">
            <span>⚡</span> Top {analysis.topMovers.length} Chỉ Tiêu Nhảy Vọt / Sụt Giảm Mạnh Nhất
          </h4>

          <div className="space-y-2">
            {analysis.topMovers.map(m => {
              const barWidth = Math.min(100, Math.max(8, Math.round((Math.abs(m.deltaPct) / maxAbsMover) * 100)));
              const barColor =
                m.sentiment === 'POSITIVE'
                  ? 'bg-emerald-500'
                  : m.sentiment === 'NEGATIVE'
                    ? 'bg-rose-500'
                    : 'bg-indigo-500';

              return (
                <div
                  key={m.key}
                  className="p-3 rounded-2xl bg-gray-50/90 dark:bg-slate-800/50 border border-gray-200/60 dark:border-slate-700/70 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-slate-200/80 dark:bg-slate-700 text-slate-700 dark:text-slate-300 shrink-0">
                        {m.group}
                      </span>
                      <span className="font-bold text-gray-800 dark:text-slate-100 truncate">
                        {m.label}
                      </span>
                    </div>
                    <DeltaBadge pct={m.deltaPct} sentiment={m.sentiment} />
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-gray-500 dark:text-slate-400">
                    <span>{formatBn(m.prevVal)} → <b className="text-gray-800 dark:text-slate-200">{formatBn(m.currVal)}</b></span>
                    <span className="font-semibold">
                      {m.deltaAbs >= 0 ? '+' : ''}{formatBn(m.deltaAbs)}
                    </span>
                  </div>

                  <div className="h-1.5 w-full bg-gray-200/80 dark:bg-slate-700/80 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${barColor}`}
                      style={{ width: `${barWidth}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
