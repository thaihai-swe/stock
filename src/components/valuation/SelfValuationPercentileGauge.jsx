import React, { useMemo } from 'react';
import { computeSelfValuationPercentile } from '../../utils/selfValuationPercentile.js';

function SemiCircleGauge({ percentile = 50, zone }) {
  const clamped = Math.max(0, Math.min(100, Number(percentile) || 0));
  // Góc quay kim từ -90° (trái = 0%) sang +90° (phải = 100%)
  const angleDeg = -90 + (clamped / 100) * 180;

  return (
    <div className="flex flex-col items-center">
      <div className="relative w-52 h-28 overflow-visible">
        <svg viewBox="0 0 220 120" className="w-full h-full">
          {/* 5 cung màu phân vị: 0-20 (Tím), 20-40 (Xanh lá), 40-60 (Xanh dương), 60-80 (Vàng), 80-100 (Đỏ) */}
          <path d="M 20 105 A 90 90 0 0 1 37.2 52.1" fill="none" stroke="#9333ea" strokeWidth="14" strokeLinecap="butt" opacity="0.85" />
          <path d="M 37.2 52.1 A 90 90 0 0 1 82.2 19.4" fill="none" stroke="#10b981" strokeWidth="14" strokeLinecap="butt" opacity="0.85" />
          <path d="M 82.2 19.4 A 90 90 0 0 1 137.8 19.4" fill="none" stroke="#3b82f6" strokeWidth="14" strokeLinecap="butt" opacity="0.85" />
          <path d="M 137.8 19.4 A 90 90 0 0 1 182.8 52.1" fill="none" stroke="#f59e0b" strokeWidth="14" strokeLinecap="butt" opacity="0.85" />
          <path d="M 182.8 52.1 A 90 90 0 0 1 200 105" fill="none" stroke="#f43f5e" strokeWidth="14" strokeLinecap="butt" opacity="0.85" />

          {/* Nhãn mốc 0 / 50 / 100 */}
          <text x="14" y="118" fontSize="9" className="fill-gray-400 font-bold">0% Rẻ</text>
          <text x="102" y="10" fontSize="9" className="fill-gray-400 font-bold">50%</text>
          <text x="174" y="118" fontSize="9" className="fill-gray-400 font-bold">100% Đắt</text>

          {/* Kim đồng hồ xoay theo phân vị */}
          <g transform={`translate(110, 105) rotate(${angleDeg})`}>
            <polygon points="-3.5,0 0,-74 3.5,0" className="fill-slate-800 dark:fill-white" />
            <circle cx="0" cy="0" r="7" className="fill-slate-800 dark:fill-white" />
            <circle cx="0" cy="0" r="3" className="fill-white dark:fill-slate-900" />
          </g>
        </svg>
      </div>

      <div className="text-center -mt-1 space-y-1">
        <div className="text-2xl font-black text-gray-900 dark:text-white tracking-tight">
          Phân vị P{clamped}
        </div>
        <span className={`inline-block text-[11px] font-extrabold px-3 py-0.5 rounded-full ${zone.badgeClass}`}>
          {zone.label}
        </span>
      </div>
    </div>
  );
}

function MultiplePercentileRow({ title, stats }) {
  if (!stats) return null;

  const isCheap = stats.percentile <= 40;
  const isExpensive = stats.percentile >= 70;
  const zColor =
    stats.zScore <= -0.5
      ? 'text-emerald-600 dark:text-emerald-400'
      : stats.zScore >= 0.5
        ? 'text-rose-500'
        : 'text-gray-600 dark:text-slate-300';

  return (
    <div className="p-3.5 rounded-2xl bg-gray-50/80 dark:bg-slate-900/50 border border-gray-100 dark:border-slate-800 space-y-2.5">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2">
          <span className="text-xs font-extrabold text-gray-800 dark:text-slate-100">{title}</span>
          <span className="text-sm font-black text-indigo-600 dark:text-indigo-400">
            {stats.current.toFixed(2)}x
          </span>
        </div>
        <div className="flex items-center gap-1.5 flex-wrap text-[11px]">
          <span className={`font-extrabold px-2 py-0.5 rounded-full ${
            isCheap
              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300'
              : isExpensive
                ? 'bg-rose-100 text-rose-800 dark:bg-rose-950/70 dark:text-rose-300'
                : 'bg-blue-100 text-blue-800 dark:bg-blue-950/70 dark:text-blue-300'
          }`}>
            P{stats.percentile} (Rẻ hơn {stats.cheaperThanPct}% lịch sử)
          </span>
          <span className={`font-bold ${zColor}`}>
            Z: {stats.zScore > 0 ? `+${stats.zScore}` : stats.zScore}σ
          </span>
        </div>
      </div>

      {/* Thanh phân vị 0 -> 100 */}
      <div className="relative h-2 w-full rounded-full bg-gradient-to-r from-purple-500 via-emerald-400 via-blue-400 via-amber-400 to-rose-500 opacity-85">
        <div
          className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3.5 h-3.5 rounded-full bg-slate-900 dark:bg-white border-2 border-white dark:border-slate-900 shadow-sm"
          style={{ left: `${Math.max(3, Math.min(97, stats.percentile))}%` }}
        />
      </div>

      <div className="flex items-center justify-between text-[11px] text-gray-500 dark:text-slate-400 flex-wrap gap-1">
        <span>Min: <b className="text-gray-700 dark:text-slate-200">{stats.min}x</b></span>
        <span>Trung vị (P50): <b className="text-gray-700 dark:text-slate-200">{stats.median}x</b></span>
        <span>Max: <b className="text-gray-700 dark:text-slate-200">{stats.max}x</b></span>
        <span>
          Về P50:{' '}
          <b className={stats.reversionToMedianPct >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'}>
            {stats.reversionToMedianPct >= 0 ? '+' : ''}{stats.reversionToMedianPct}%
          </b>
        </span>
      </div>

      {/* Chuỗi lịch sử từng năm */}
      {Array.isArray(stats.history) && stats.history.length > 0 && (
        <div className="flex items-center gap-1.5 flex-wrap pt-1 border-t border-gray-200/60 dark:border-slate-800">
          <span className="text-[10px] font-bold text-gray-400">Lịch sử:</span>
          {stats.history.map(h => (
            <span
              key={h.year}
              className="text-[10px] font-semibold px-2 py-0.5 rounded-lg bg-white dark:bg-slate-800 border border-gray-200/80 dark:border-slate-700 text-gray-600 dark:text-slate-300"
            >
              {h.year}: <b>{h.value}x</b>
            </span>
          ))}
          <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300">
            Hiện tại: {stats.current}x
          </span>
        </div>
      )}
    </div>
  );
}

export default function SelfValuationPercentileGauge({
  financials,
  historicalBands,
  currentPrice,
  symbol,
  eps,
  bvps,
}) {
  const result = useMemo(
    () =>
      computeSelfValuationPercentile({
        financials,
        historicalBands,
        currentPrice,
        eps,
        bvps,
      }),
    [financials, historicalBands, currentPrice, eps, bvps]
  );

  if (!result.hasData) return null;

  return (
    <div className="p-4 sm:p-5 rounded-3xl bg-gradient-to-br from-indigo-50/70 via-white to-teal-50/50 dark:from-slate-900 dark:via-slate-900 dark:to-indigo-950/25 border border-indigo-100 dark:border-slate-700/80 space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <span className="text-[11px] font-extrabold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
            🧭 Thước Đo Phân Vị Định Giá Tự Thân — {symbol}
          </span>
          <p className="text-xs text-gray-500 dark:text-slate-400 mt-0.5">
            Định vị mức đắt/rẻ hiện tại so với chính lịch sử {result.yearsCount} năm của {symbol} (không so khập khiễng với ngành)
          </p>
        </div>
        <div className="text-right text-xs">
          <span className="text-gray-400 block text-[10px]">Biên hồi quy về Trung vị (P50)</span>
          <span className={`font-black text-sm ${result.compositeReversionPct >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'}`}>
            {result.compositeReversionPct >= 0 ? `+${result.compositeReversionPct}%` : `${result.compositeReversionPct}%`}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
        {/* Cột Trái: Đồng hồ bán nguyệt tổng hợp */}
        <div className="lg:col-span-4 flex flex-col items-center justify-center p-3 rounded-2xl bg-white/80 dark:bg-slate-800/50 border border-gray-100 dark:border-slate-800 space-y-2">
          <SemiCircleGauge percentile={result.compositePercentile} zone={result.zone} />
          <p className="text-[11px] text-center text-gray-600 dark:text-slate-300 leading-relaxed pt-1">
            Hiện rẻ hơn <b className="text-indigo-600 dark:text-indigo-400">{result.cheaperThanPct}%</b> thời gian trong {result.yearsCount} năm qua. {result.zone.description}
          </p>
        </div>

        {/* Cột Phải: Chi tiết P/E và P/B */}
        <div className="lg:col-span-8 space-y-3">
          <MultiplePercentileRow title="Phân Vị Lịch Sử P/E" stats={result.pe} />
          <MultiplePercentileRow title="Phân Vị Lịch Sử P/B" stats={result.pb} />
        </div>
      </div>
    </div>
  );
}
