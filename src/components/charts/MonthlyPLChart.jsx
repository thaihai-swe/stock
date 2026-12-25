import { useState, useMemo, useEffect } from 'react';
import {
  BarChart,
  Bar,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Cell,
  ReferenceLine,
} from 'recharts';
import { fmtMoney, getStockColor, plColor } from '../../utils/format.js';
import { useChartTheme } from '../../utils/useChartTheme.js';
import { computePeriodicProfitContribution } from '../../utils/scenarioAnalytics.js';

export default function MonthlyPLChart({
  buyOrders = [],
  sellOrders = [],
  dividends = [],
  onSelectSymbol = null,
}) {
  const [viewMode, setViewMode] = useState('periodic'); // 'periodic' | 'cumulative'
  const [granularity, setGranularity] = useState('month'); // 'month' | 'quarter'
  const [selectedPeriodKey, setSelectedPeriodKey] = useState('');
  const chartTheme = useChartTheme();

  const contributionData = useMemo(() => {
    return computePeriodicProfitContribution({
      buyOrders,
      sellOrders,
      dividends,
      granularity,
    });
  }, [buyOrders, sellOrders, dividends, granularity]);

  const { periods, summary } = contributionData;

  // Mặc định chọn kỳ gần nhất khi dữ liệu hoặc chu kỳ thay đổi
  useEffect(() => {
    if (periods.length === 0) {
      setSelectedPeriodKey('');
      return;
    }
    if (!selectedPeriodKey || !periods.some(p => p.key === selectedPeriodKey)) {
      setSelectedPeriodKey(periods[periods.length - 1].key);
    }
  }, [periods, selectedPeriodKey]);

  const selectedPeriod = useMemo(
    () => periods.find(p => p.key === selectedPeriodKey) || periods[periods.length - 1] || null,
    [periods, selectedPeriodKey]
  );

  if (periods.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-64 text-gray-400">
        <span className="text-3xl mb-1">📊</span>
        <p className="text-sm">Chưa có giao dịch bán hoặc cổ tức tiền mặt để thống kê đóng góp lợi nhuận</p>
      </div>
    );
  }

  const periodUnitLabel = granularity === 'quarter' ? 'Quý' : 'Tháng';
  const isCumulativeFinalPos = summary.finalCumulativePL >= 0;

  // Custom Tooltip cho chế độ Theo Kỳ (Tháng / Quý) kèm Top 3 mã đóng góp
  const PeriodicTooltip = ({ active, payload }) => {
    if (!active || !payload || !payload.length) return null;
    const d = payload[0].payload;
    const isPositive = d.totalReturn >= 0;

    return (
      <div className="bg-white dark:bg-slate-900 p-3.5 rounded-2xl shadow-xl border border-gray-100 dark:border-slate-800 text-xs min-w-[220px] space-y-1.5">
        <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-gray-100 dark:border-slate-800">
          <span className="font-extrabold text-gray-900 dark:text-slate-100 text-sm">
            {periodUnitLabel} {d.label}
          </span>
          {summary.baseCapital > 0 && (
            <span className={`text-[10px] font-black px-2 py-0.5 rounded-full ${
              isPositive
                ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                : 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300'
            }`}>
              {d.contributionPctPts >= 0 ? '+' : ''}{d.contributionPctPts}% vốn
            </span>
          )}
        </div>

        <div className="space-y-0.5">
          <div className="flex justify-between">
            <span className="text-gray-500 dark:text-slate-400">Tổng lợi nhuận kỳ:</span>
            <span className={`font-black ${isPositive ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500 dark:text-rose-400'}`}>
              {isPositive ? '+' : ''}{fmtMoney(d.totalReturn)}đ
            </span>
          </div>
          {d.count > 0 && (
            <div className="flex justify-between text-[11px] text-gray-500 dark:text-slate-400">
              <span>• Lãi chốt ({d.count} lệnh):</span>
              <span className={plColor(d.realizedPL)}>{d.realizedPL >= 0 ? '+' : ''}{fmtMoney(d.realizedPL)}đ</span>
            </div>
          )}
          {d.cashDividend > 0 && (
            <div className="flex justify-between text-[11px] text-amber-600 dark:text-amber-400">
              <span>• Cổ tức tiền mặt:</span>
              <span>+{fmtMoney(d.cashDividend)}đ</span>
            </div>
          )}
        </div>

        {d.contributors && d.contributors.length > 0 && (
          <div className="pt-1.5 border-t border-gray-100 dark:border-slate-800 space-y-1">
            <span className="text-[10px] font-bold uppercase text-gray-400 dark:text-slate-500 block">
              Top mã đóng góp (nhấn cột để xem chi tiết):
            </span>
            {d.contributors.slice(0, 3).map(c => (
              <div key={c.symbol} className="flex items-center justify-between text-[11px]">
                <span className="font-bold text-gray-700 dark:text-slate-200">{c.symbol}</span>
                <span className={`font-bold ${plColor(c.totalPL)}`}>
                  {c.totalPL >= 0 ? '+' : ''}{fmtMoney(c.totalPL)}đ
                  {summary.baseCapital > 0 ? ` (${c.contributionPctPts >= 0 ? '+' : ''}${c.contributionPctPts}%)` : ''}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  };

  // Custom Tooltip cho chế độ Lũy Kế
  const CumulativeTooltip = ({ active, payload }) => {
    if (!active || !payload || !payload.length) return null;
    const d = payload[0].payload;
    const isCumulativePos = d.cumulativePL >= 0;
    const isPeriodPos = d.totalReturn >= 0;

    return (
      <div className="bg-white dark:bg-slate-900 p-3 rounded-xl shadow-lg border border-gray-100 dark:border-slate-800 text-xs">
        <p className="font-bold text-gray-800 dark:text-slate-100 text-sm">{periodUnitLabel} {d.label}</p>
        <div className="mt-1.5 space-y-1">
          <p className={`font-extrabold text-sm ${isCumulativePos ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500 dark:text-rose-400'}`}>
            Lũy kế: {isCumulativePos ? '+' : ''}{fmtMoney(d.cumulativePL)}đ
          </p>
          <p className="text-gray-600 dark:text-slate-300">
            Kỳ này:{' '}
            <b className={isPeriodPos ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500 dark:text-rose-400'}>
              {isPeriodPos ? '+' : ''}{fmtMoney(d.totalReturn)}đ
            </b>{' '}
            ({d.count} lệnh{d.cashDividend > 0 ? ' + cổ tức' : ''})
          </p>
        </div>
      </div>
    );
  };

  const maxAbsContributorPL = selectedPeriod
    ? Math.max(1, ...selectedPeriod.contributors.map(c => Math.abs(c.totalPL)))
    : 1;

  return (
    <div className="w-full space-y-4">
      {/* Header Điều Khiển & Chỉ Số Tóm Tắt */}
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-2 text-xs flex-wrap">
          <span className="text-gray-500 dark:text-slate-400">
            {viewMode === 'periodic' ? (
              <>
                <b>{summary.totalPeriods}</b> {granularity === 'quarter' ? 'quý' : 'tháng'} ({summary.positivePeriodsCount}/{summary.totalPeriods} kỳ dương)
              </>
            ) : (
              <>
                Lũy kế thực nhận:{' '}
                <b className={isCumulativeFinalPos ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500 dark:text-rose-400'}>
                  {isCumulativeFinalPos ? '+' : ''}{fmtMoney(summary.finalCumulativePL)}đ
                </b>
              </>
            )}
          </span>
          {summary.bestPeriod && (
            <span className="hidden sm:inline-flex items-center text-[11px] bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 px-2 py-0.5 rounded-md border border-emerald-100 dark:border-emerald-800/50">
              🏆 {periodUnitLabel} đỉnh: {summary.bestPeriod.label} (+{fmtMoney(summary.bestPeriod.totalReturn)}đ)
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          {/* Toggle Tháng / Quý */}
          <div className="inline-flex bg-gray-100 dark:bg-slate-800 p-0.5 rounded-xl text-[11px]">
            <button
              type="button"
              onClick={() => setGranularity('month')}
              className={`px-2.5 py-1 rounded-lg font-bold transition-all cursor-pointer ${
                granularity === 'month'
                  ? 'bg-white dark:bg-slate-700 text-indigo-700 dark:text-indigo-300 shadow-2xs'
                  : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200'
              }`}
            >
              Theo Tháng
            </button>
            <button
              type="button"
              onClick={() => setGranularity('quarter')}
              className={`px-2.5 py-1 rounded-lg font-bold transition-all cursor-pointer ${
                granularity === 'quarter'
                  ? 'bg-white dark:bg-slate-700 text-indigo-700 dark:text-indigo-300 shadow-2xs'
                  : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200'
              }`}
            >
              Theo Quý
            </button>
          </div>

          {/* Toggle Theo Kỳ / Lũy Kế */}
          <div className="inline-flex bg-gray-100 dark:bg-slate-800 p-0.5 rounded-xl text-[11px]">
            <button
              type="button"
              onClick={() => setViewMode('periodic')}
              className={`px-2.5 py-1 rounded-lg font-bold transition-all cursor-pointer ${
                viewMode === 'periodic'
                  ? 'bg-white dark:bg-slate-700 text-indigo-700 dark:text-indigo-300 shadow-2xs'
                  : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200'
              }`}
            >
              📊 Từng {periodUnitLabel}
            </button>
            <button
              type="button"
              onClick={() => setViewMode('cumulative')}
              className={`px-2.5 py-1 rounded-lg font-bold transition-all cursor-pointer ${
                viewMode === 'cumulative'
                  ? 'bg-white dark:bg-slate-700 text-indigo-700 dark:text-indigo-300 shadow-2xs'
                  : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200'
              }`}
            >
              📈 Lũy Kế
            </button>
          </div>
        </div>
      </div>

      {/* Biểu Đồ Chính */}
      <div className="w-full h-60 sm:h-68">
        <ResponsiveContainer width="100%" height="100%">
          {viewMode === 'periodic' ? (
            <BarChart data={periods} margin={{ top: 10, right: 10, left: 10, bottom: 16 }}>
              <ReferenceLine y={0} stroke={chartTheme.axisColor} strokeDasharray="3 3" />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 11, fill: chartTheme.textColor }}
                axisLine={{ stroke: chartTheme.axisColor }}
                tickLine={false}
              />
              <YAxis
                tick={{ fontSize: 10, fill: chartTheme.textColor }}
                tickFormatter={(val) => {
                  if (Math.abs(val) >= 1_000_000) return `${(val / 1_000_000).toFixed(1)}M`;
                  if (Math.abs(val) >= 1_000) return `${(val / 1_000).toFixed(0)}k`;
                  return val;
                }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip content={<PeriodicTooltip />} />
              <Bar
                dataKey="totalReturn"
                radius={[5, 5, 0, 0]}
                cursor="pointer"
                onClick={(entry) => {
                  if (entry?.key) setSelectedPeriodKey(entry.key);
                }}
              >
                {periods.map((entry, index) => {
                  const isSelected = entry.key === selectedPeriod?.key;
                  const baseColor = entry.totalReturn >= 0 ? chartTheme.successColor : chartTheme.dangerColor;
                  return (
                    <Cell
                      key={`bar-${index}`}
                      fill={baseColor}
                      fillOpacity={isSelected ? 1 : 0.65}
                      stroke={isSelected ? '#6366f1' : 'none'}
                      strokeWidth={isSelected ? 2 : 0}
                    />
                  );
                })}
              </Bar>
            </BarChart>
          ) : (
            <AreaChart data={periods} margin={{ top: 10, right: 15, left: 10, bottom: 16 }}>
              <defs>
                <linearGradient id="colorCumulativePos" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor={chartTheme.successColor} stopOpacity={0.35} />
                  <stop offset="95%" stopColor={chartTheme.successColor} stopOpacity={0.0} />
                </linearGradient>
                <linearGradient id="colorCumulativeNeg" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor={chartTheme.dangerColor} stopOpacity={0.35} />
                  <stop offset="95%" stopColor={chartTheme.dangerColor} stopOpacity={0.0} />
                </linearGradient>
              </defs>
              <ReferenceLine y={0} stroke={chartTheme.axisColor} strokeDasharray="3 3" />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 11, fill: chartTheme.textColor }}
                axisLine={{ stroke: chartTheme.axisColor }}
                tickLine={false}
              />
              <YAxis
                tick={{ fontSize: 10, fill: chartTheme.textColor }}
                tickFormatter={(val) => {
                  if (Math.abs(val) >= 1_000_000) return `${(val / 1_000_000).toFixed(1)}M`;
                  if (Math.abs(val) >= 1_000) return `${(val / 1_000).toFixed(0)}k`;
                  return val;
                }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip content={<CumulativeTooltip />} />
              <Area
                type="monotone"
                dataKey="cumulativePL"
                stroke={isCumulativeFinalPos ? '#10b981' : '#ef4444'}
                strokeWidth={2.5}
                fill={isCumulativeFinalPos ? 'url(#colorCumulativePos)' : 'url(#colorCumulativeNeg)'}
                dot={{ r: 3, fill: isCumulativeFinalPos ? '#10b981' : '#ef4444' }}
                activeDot={{ r: 5 }}
              />
            </AreaChart>
          )}
        </ResponsiveContainer>
      </div>

      {/* Bảng Giải Phẫu Đóng Góp Từng Mã Cổ Phiếu Của Kỳ Đang Chọn */}
      {selectedPeriod && selectedPeriod.contributors.length > 0 && (
        <div className="bg-gray-50/80 dark:bg-slate-800/40 rounded-2xl p-3.5 sm:p-4 border border-gray-100 dark:border-slate-800 space-y-2.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-gray-200/60 dark:border-slate-700/60">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-extrabold text-gray-800 dark:text-slate-100">
                🎯 Đóng góp từng mã — {periodUnitLabel} {selectedPeriod.label}
              </span>
              <span className={`font-black ${plColor(selectedPeriod.totalReturn)}`}>
                {selectedPeriod.totalReturn >= 0 ? '+' : ''}{fmtMoney(selectedPeriod.totalReturn)}đ
              </span>
              {summary.baseCapital > 0 && (
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200/60 dark:border-indigo-800/50">
                  {selectedPeriod.contributionPctPts >= 0 ? '+' : ''}{selectedPeriod.contributionPctPts} điểm % vốn
                </span>
              )}
            </div>

            {/* Bộ chọn nhanh kỳ */}
            <select
              value={selectedPeriod.key}
              onChange={(e) => setSelectedPeriodKey(e.target.value)}
              className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-700 rounded-xl px-2.5 py-1 text-[11px] font-bold text-gray-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer"
            >
              {[...periods].reverse().map(p => (
                <option key={p.key} value={p.key}>
                  {periodUnitLabel} {p.label} ({p.totalReturn >= 0 ? '+' : ''}{fmtMoney(p.totalReturn)}đ)
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-2">
            {selectedPeriod.contributors.map(c => {
              const color = getStockColor(c.symbol);
              const barWidthPct = Math.max(4, Math.round((Math.abs(c.totalPL) / maxAbsContributorPL) * 100));
              const isPos = c.totalPL >= 0;
              return (
                <div key={c.symbol} className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <button
                        type="button"
                        onClick={() => onSelectSymbol && onSelectSymbol(c.symbol)}
                        className="inline-flex items-center px-2 py-0.5 rounded-lg font-black text-[11px] border cursor-pointer shrink-0"
                        style={{ backgroundColor: `${color}15`, borderColor: `${color}40`, color }}
                        title={`Xem sổ cái ${c.symbol}`}
                      >
                        {c.symbol}
                      </button>
                      <span className="text-[11px] text-gray-400 dark:text-slate-500 truncate">
                        {c.tradesCount > 0 ? `${c.tradesCount} lệnh chốt` : ''}
                        {c.tradesCount > 0 && c.cashDividend > 0 ? ' • ' : ''}
                        {c.cashDividend > 0 ? `Cổ tức +${fmtMoney(c.cashDividend)}đ` : ''}
                      </span>
                    </div>

                    <div className="text-right shrink-0 flex items-center gap-2">
                      <span className={`font-black ${plColor(c.totalPL)}`}>
                        {isPos ? '+' : ''}{fmtMoney(c.totalPL)}đ
                      </span>
                      {summary.baseCapital > 0 && (
                        <span className={`font-mono text-[10px] font-bold px-1.5 py-0.2 rounded-md ${
                          isPos
                            ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                            : 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300'
                        }`}>
                          {c.contributionPctPts >= 0 ? '+' : ''}{c.contributionPctPts}%
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="h-1.5 w-full bg-gray-200/70 dark:bg-slate-700/60 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${isPos ? 'bg-emerald-500' : 'bg-rose-500'}`}
                      style={{ width: `${barWidthPct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
