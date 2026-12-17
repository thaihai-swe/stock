import {
  ResponsiveContainer,
  AreaChart,
  Area,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ReferenceLine,
} from 'recharts';
import { useChartTheme } from '../../../utils/useChartTheme.js';

function NavTooltip({ active, payload, benchLabel }) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload;
  if (!row) return null;

  return (
    <div className="bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm border border-slate-200 dark:border-slate-700 rounded-xl p-3 shadow-lg text-xs tabular-nums space-y-1">
      <div className="font-bold text-slate-800 dark:text-slate-100 border-b border-slate-100 dark:border-slate-800 pb-1">
        {row.date}
      </div>
      <div className="flex items-center justify-between gap-4">
        <span className="text-indigo-600 dark:text-indigo-400 font-semibold">Danh mục của bạn:</span>
        <span className="font-bold text-slate-900 dark:text-white">
          {row.portIndex.toFixed(1)}tr ({row.portReturn >= 0 ? '+' : ''}{row.portReturn}%)
        </span>
      </div>
      <div className="flex items-center justify-between gap-4">
        <span className="text-slate-500 dark:text-slate-400">{benchLabel}:</span>
        <span className="font-semibold text-slate-700 dark:text-slate-300">
          {row.benchIndex.toFixed(1)}tr ({row.benchReturn >= 0 ? '+' : ''}{row.benchReturn}%)
        </span>
      </div>
      <div className="flex items-center justify-between gap-4 pt-1 border-t border-slate-100 dark:border-slate-800">
        <span className="text-rose-500">Sụt giảm từ đỉnh (DD):</span>
        <span className="font-semibold text-rose-600 dark:text-rose-400">
          {row.portDrawdown}% <span className="text-slate-400 font-normal">vs {row.benchDrawdown}%</span>
        </span>
      </div>
    </div>
  );
}

export default function PerformanceNavChart({ navSeries = [], benchLabel = 'VN-Index', loading = false }) {
  const chartTheme = useChartTheme();

  if (loading && navSeries.length === 0) {
    return (
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-6 flex items-center justify-center h-[340px] text-xs text-slate-400">
        Đang tải dữ liệu chuỗi tăng trưởng NAV &amp; {benchLabel}...
      </div>
    );
  }

  return (
    <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 sm:p-6 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
            Tăng Trưởng Tài Sản Giả Lập (Cơ Sở 100 Triệu) &amp; Mức Sụt Giảm Từ Đỉnh
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Chuẩn hóa về mốc 100 tại ngày đầu kỳ để đối chiếu trực tiếp hiệu quả tăng trưởng và khả năng giữ thành quả khi thị trường điều chỉnh.
          </p>
        </div>
        <div className="flex items-center gap-4 text-xs shrink-0">
          <span className="flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-200">
            <span className="w-3 h-0.5 inline-block rounded bg-indigo-600 dark:bg-indigo-400" />
            Danh mục của bạn
          </span>
          <span className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
            <span className="w-3 h-0.5 inline-block rounded border-t-2 border-dashed border-amber-500" />
            {benchLabel}
          </span>
        </div>
      </div>

      {/* Tầng 1: Biểu đồ tăng trưởng cơ sở 100 */}
      <div className="h-[220px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={navSeries} syncId="perfFactsheetSync" margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
            <defs>
              <linearGradient id="perfPortGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#4f46e5" stopOpacity={0.28} />
                <stop offset="95%" stopColor="#4f46e5" stopOpacity={0.0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke={chartTheme.gridColor} vertical={false} />
            <XAxis
              dataKey="dateLabel"
              tick={{ fill: chartTheme.textColor, fontSize: 11 }}
              tickLine={false}
              axisLine={false}
              minTickGap={28}
            />
            <YAxis
              domain={['auto', 'auto']}
              tick={{ fill: chartTheme.textColor, fontSize: 11 }}
              tickLine={false}
              axisLine={false}
              tickFormatter={(v) => `${Math.round(v)}`}
            />
            <Tooltip content={<NavTooltip benchLabel={benchLabel} />} />
            <ReferenceLine y={100} stroke={chartTheme.gridColor} strokeDasharray="4 4" />
            <Area
              type="monotone"
              dataKey="portIndex"
              name="Danh mục"
              stroke="#4f46e5"
              strokeWidth={2.5}
              fill="url(#perfPortGrad)"
              dot={false}
              activeDot={{ r: 4, fill: '#4f46e5' }}
            />
            <Line
              type="monotone"
              dataKey="benchIndex"
              name={benchLabel}
              stroke="#f59e0b"
              strokeWidth={1.8}
              strokeDasharray="5 4"
              dot={false}
              activeDot={{ r: 3.5, fill: '#f59e0b' }}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>

      {/* Tầng 2: Underwater Drawdown Chart */}
      <div className="space-y-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-slate-700 dark:text-slate-300">
            Underwater Drawdown (% sụt giảm so với đỉnh gần nhất)
          </span>
          <div className="flex items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400">
            <span className="flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-xs bg-rose-500/30 border border-rose-500" />
              Danh mục
            </span>
            <span className="flex items-center gap-1">
              <span className="w-3 h-0.5 border-t-2 border-dashed border-slate-400" />
              {benchLabel}
            </span>
          </div>
        </div>

        <div className="h-[115px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={navSeries} syncId="perfFactsheetSync" margin={{ top: 6, right: 12, left: -12, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={chartTheme.gridColor} vertical={false} />
              <XAxis
                dataKey="dateLabel"
                tick={{ fill: chartTheme.textColor, fontSize: 11 }}
                tickLine={false}
                axisLine={false}
                minTickGap={28}
              />
              <YAxis
                domain={['auto', 0]}
                tick={{ fill: chartTheme.textColor, fontSize: 11 }}
                tickLine={false}
                axisLine={false}
                tickFormatter={(v) => `${v}%`}
              />
              <Tooltip content={<NavTooltip benchLabel={benchLabel} />} />
              <ReferenceLine y={0} stroke={chartTheme.gridColor} />
              <Area
                type="monotone"
                dataKey="portDrawdown"
                name="Drawdown Danh mục"
                stroke="#f43f5e"
                strokeWidth={1.8}
                fill="#f43f5e"
                fillOpacity={0.16}
                dot={false}
              />
              <Line
                type="monotone"
                dataKey="benchDrawdown"
                name={`Drawdown ${benchLabel}`}
                stroke="#94a3b8"
                strokeWidth={1.4}
                strokeDasharray="4 3"
                dot={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>
    </section>
  );
}
