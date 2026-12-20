import React, { useMemo } from 'react';
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { buildPriceVsFairValueDrift } from '../../utils/overreactionAndValueDrift.js';
import { formatVND } from '../../utils/format.js';

const DIAGNOSIS_STYLES = {
  emerald: {
    box: 'bg-emerald-50/80 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/70',
    badge: 'bg-emerald-600 text-white',
    text: 'text-emerald-900 dark:text-emerald-200',
  },
  amber: {
    box: 'bg-amber-50/80 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800/70',
    badge: 'bg-amber-500 text-white',
    text: 'text-amber-950 dark:text-amber-200',
  },
  blue: {
    box: 'bg-blue-50/80 dark:bg-blue-950/30 border-blue-200 dark:border-blue-800/70',
    badge: 'bg-blue-600 text-white',
    text: 'text-blue-900 dark:text-blue-200',
  },
  rose: {
    box: 'bg-rose-50/80 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800/70',
    badge: 'bg-rose-600 text-white',
    text: 'text-rose-950 dark:text-rose-200',
  },
};

function ValueDriftTooltip({ active, payload, label }) {
  if (!active || !payload || payload.length === 0) return null;
  const pt = payload[0]?.payload;
  if (!pt) return null;

  return (
    <div className="bg-white/95 dark:bg-slate-900/95 border border-gray-200 dark:border-slate-700 rounded-2xl p-3 shadow-lg text-xs space-y-1.5 min-w-[200px]">
      <div className="font-extrabold text-gray-800 dark:text-slate-100 border-b border-gray-100 dark:border-slate-800 pb-1">
        📅 Mốc {label}
      </div>
      <div className="flex justify-between gap-3">
        <span className="text-emerald-600 font-semibold">Giá trị nội tại:</span>
        <b className="text-gray-900 dark:text-white">{formatVND(pt.fairValue)}</b>
      </div>
      <div className="flex justify-between gap-3">
        <span className="text-indigo-600 font-semibold">Thị giá:</span>
        <b className="text-gray-900 dark:text-white">{formatVND(pt.price)}</b>
      </div>
      <div className="flex justify-between gap-3 pt-1 border-t border-gray-100 dark:border-slate-800">
        <span className="text-gray-500">Biên an toàn (MoS):</span>
        <b className={pt.gapPct >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'}>
          {pt.gapPct >= 0 ? `+${pt.gapPct}%` : `${pt.gapPct}%`}
        </b>
      </div>
    </div>
  );
}

export default function PriceVsFairValueDriftCard({
  financials,
  historicalBands,
  currentPrice,
  consensusFairValue,
  symbol,
}) {
  const drift = useMemo(
    () =>
      buildPriceVsFairValueDrift({
        financials,
        historicalBands,
        currentPrice,
        consensusFairValue,
      }),
    [financials, historicalBands, currentPrice, consensusFairValue]
  );

  if (!drift.hasData) {
    return (
      <div className="p-6 text-center text-xs text-gray-500 dark:text-slate-400">
        {drift.reason || 'Chưa đủ dữ liệu nhiều năm để vẽ biểu đồ dịch chuyển Giá trị nội tại.'}
      </div>
    );
  }

  const diagStyle = DIAGNOSIS_STYLES[drift.diagnosis.color] || DIAGNOSIS_STYLES.blue;

  return (
    <div className="space-y-5">
      {/* 1. CHẨN ĐOÁN DỊCH CHUYỂN GIÁ TRỊ */}
      <div className={`p-4 rounded-2xl border space-y-1.5 ${diagStyle.box}`}>
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2 flex-wrap">
            <span className={`text-[11px] font-extrabold px-2.5 py-0.5 rounded-full ${diagStyle.badge}`}>
              {drift.diagnosis.label}
            </span>
            <span className="text-xs font-bold text-gray-600 dark:text-slate-300">
              {symbol} · P/E chuẩn hóa: {drift.medianPe}x · P/B chuẩn hóa: {drift.medianPb}x
            </span>
          </div>
          <span className="text-xs font-extrabold text-gray-700 dark:text-slate-200">
            Tăng trưởng Giá trị nội tại: <b className="text-emerald-600 dark:text-emerald-400">{drift.fairValueCagrPct >= 0 ? '+' : ''}{drift.fairValueCagrPct}%/năm</b>
          </span>
        </div>
        <p className={`text-xs leading-relaxed font-medium ${diagStyle.text}`}>
          {drift.diagnosis.summary}
        </p>
      </div>

      {/* 2. 3 KPI SO SÁNH TỐC ĐỘ GIÁ vs GIÁ TRỊ */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="p-3.5 rounded-2xl bg-gray-50/90 dark:bg-slate-800/60 border border-gray-200/70 dark:border-slate-700/80">
          <div className="text-[11px] font-bold uppercase text-gray-500 dark:text-slate-400">
            Tốc Độ Tăng Giá Trị Nội Tại
          </div>
          <div className={`text-lg font-black mt-1 ${drift.fairValueCagrPct >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'}`}>
            {drift.fairValueCagrPct >= 0 ? '+' : ''}{drift.fairValueCagrPct}% / năm
          </div>
          <div className="text-[11px] text-gray-400 mt-0.5">
            Tổng lũy kế: {drift.fairValueTotalChangePct >= 0 ? '+' : ''}{drift.fairValueTotalChangePct}%
          </div>
        </div>

        <div className="p-3.5 rounded-2xl bg-gray-50/90 dark:bg-slate-800/60 border border-gray-200/70 dark:border-slate-700/80">
          <div className="text-[11px] font-bold uppercase text-gray-500 dark:text-slate-400">
            Tốc Độ Tăng Thị Giá Cùng Kỳ
          </div>
          <div className={`text-lg font-black mt-1 ${drift.priceCagrPct >= 0 ? 'text-indigo-600 dark:text-indigo-400' : 'text-rose-500'}`}>
            {drift.priceCagrPct >= 0 ? '+' : ''}{drift.priceCagrPct}% / năm
          </div>
          <div className="text-[11px] text-gray-400 mt-0.5">
            Từ {drift.series[0].label} đến {drift.series[drift.series.length - 1].label}
          </div>
        </div>

        <div className="p-3.5 rounded-2xl bg-gray-50/90 dark:bg-slate-800/60 border border-gray-200/70 dark:border-slate-700/80">
          <div className="text-[11px] font-bold uppercase text-gray-500 dark:text-slate-400">
            Độ Lệch Hiện Tại (MoS)
          </div>
          <div className={`text-lg font-black mt-1 ${drift.currentGapPct >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'}`}>
            {drift.currentGapPct >= 0 ? `+${drift.currentGapPct}%` : `${drift.currentGapPct}%`}
          </div>
          <div className="text-[11px] text-gray-400 mt-0.5">
            {drift.currentGapPct >= 0 ? 'Thị giá đang nằm dưới Giá trị nội tại' : 'Thị giá đang cao hơn Giá trị nội tại'}
          </div>
        </div>
      </div>

      {/* 3. BIỂU ĐỒ PRICE vs FAIR VALUE DRIFT */}
      <div className="h-[260px] w-full bg-gray-50/60 dark:bg-slate-800/30 rounded-2xl p-3 border border-gray-100 dark:border-slate-800">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={drift.series} margin={{ top: 10, right: 16, left: 4, bottom: 5 }}>
            <defs>
              <linearGradient id="fvAreaGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#10b981" stopOpacity={0.28} />
                <stop offset="95%" stopColor="#10b981" stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
            <XAxis dataKey="label" tick={{ fontSize: 11 }} />
            <YAxis
              tick={{ fontSize: 11 }}
              tickFormatter={v => `${Math.round(v / 1000)}k`}
              width={46}
              domain={['auto', 'auto']}
            />
            <Tooltip content={<ValueDriftTooltip />} />
            <Legend wrapperStyle={{ fontSize: '11px' }} />
            <Area
              type="monotone"
              dataKey="fairValue"
              name="Đường Giá Trị Nội Tại"
              stroke="#10b981"
              strokeWidth={2.5}
              fill="url(#fvAreaGrad)"
              dot={{ r: 4, fill: '#10b981' }}
            />
            <Line
              type="monotone"
              dataKey="price"
              name="Đường Thị Giá"
              stroke="#4f46e5"
              strokeWidth={3}
              dot={{ r: 4, fill: '#4f46e5' }}
              activeDot={{ r: 6 }}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
