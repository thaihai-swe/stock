import { useEffect, useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ReferenceLine,
  Cell,
} from 'recharts';
import { fetchFundamentals } from '../../utils/api.js';
import { computeTradeExpectancyAnalytics } from '../../utils/strategyAnalytics.js';
import { fmtMoney, plColor } from '../../utils/format.js';
import { useChartTheme } from '../../utils/useChartTheme.js';
import AiCopilotCard from '../common/AiCopilotCard.jsx';

const DIMENSIONS = [
  { id: 'strategy', label: 'Theo Chiến Lược (Tag)', icon: '🏷️' },
  { id: 'sector', label: 'Theo Ngành', icon: '🏭' },
  { id: 'month', label: 'Theo Tháng', icon: '📅' },
  { id: 'discipline', label: 'Kỷ Luật & Tâm Lý', icon: '🧠' },
];

const CHART_METRICS = [
  { id: 'expectancyVnd', label: 'Kỳ vọng / lệnh (đ)' },
  { id: 'winRate', label: 'Win Rate (%)' },
  { id: 'netProfit', label: 'Tổng Lãi/Lỗ (đ)' },
];

function fmtFactor(val) {
  if (val === null) return '∞';
  if (val === undefined || Number.isNaN(val)) return '0.00';
  return Number(val).toFixed(2);
}

function edgeBadgeClass(tier) {
  switch (tier) {
    case 'excellent':
      return 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/60';
    case 'good':
      return 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800/60';
    case 'neutral':
      return 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800/60';
    default:
      return 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800/60';
  }
}

export default function TradeExpectancyCard({
  buyOrders = [],
  sellOrders = [],
  fundamentalsMap = {},
}) {
  const [dimension, setDimension] = useState('strategy'); // 'strategy' | 'sector' | 'month'
  const [chartMetric, setChartMetric] = useState('expectancyVnd'); // 'expectancyVnd' | 'winRate' | 'netProfit'
  const [extraFundamentals, setExtraFundamentals] = useState({});
  const chartTheme = useChartTheme();

  // Tải thêm thông tin ngành cho các mã đã chốt lời/lỗ nhưng không còn trong portfolio hiện tại
  const missingSymbolsKey = useMemo(() => {
    const syms = new Set();
    (sellOrders || []).forEach(s => {
      const sym = s.symbol?.toUpperCase();
      if (sym && !fundamentalsMap[sym] && !extraFundamentals[sym]) {
        syms.add(sym);
      }
    });
    return Array.from(syms).sort().join(',');
  }, [sellOrders, fundamentalsMap, extraFundamentals]);

  useEffect(() => {
    if (!missingSymbolsKey) return;
    let isMounted = true;
    const symbols = missingSymbolsKey.split(',').filter(Boolean);
    fetchFundamentals(symbols, false)
      .then(map => {
        if (isMounted && map) {
          setExtraFundamentals(prev => ({ ...prev, ...map }));
        }
      })
      .catch(() => {});
    return () => {
      isMounted = false;
    };
  }, [missingSymbolsKey]);

  const mergedFundamentals = useMemo(
    () => ({ ...extraFundamentals, ...fundamentalsMap }),
    [extraFundamentals, fundamentalsMap]
  );

  const analytics = useMemo(() => {
    return computeTradeExpectancyAnalytics({
      buyOrders,
      sellOrders,
      fundamentalsMap: mergedFundamentals,
    });
  }, [buyOrders, sellOrders, mergedFundamentals]);

  const { overall, byStrategy, bySector, byMonth, byDiscipline = [] } = analytics;

  const activeRows = useMemo(() => {
    if (dimension === 'sector') return bySector;
    if (dimension === 'month') return byMonth;
    if (dimension === 'discipline') return byDiscipline;
    return byStrategy;
  }, [dimension, byStrategy, bySector, byMonth, byDiscipline]);

  if (!sellOrders || sellOrders.length === 0) {
    return (
      <div className="py-12 text-center text-gray-400 dark:text-slate-500 text-xs">
        <span className="text-3xl block mb-2">🎲</span>
        <p className="font-bold text-gray-700 dark:text-slate-300">Chưa có lệnh bán đã tất toán</p>
        <p className="mt-1">Hệ thống sẽ tự động tính Win Rate, Profit Factor và Expectancy ngay khi bạn có lệnh chốt lời hoặc cắt lỗ.</p>
      </div>
    );
  }

  const CustomTooltip = ({ active, payload }) => {
    if (!active || !payload || !payload.length) return null;
    const row = payload[0].payload;
    return (
      <div className="bg-white dark:bg-slate-900 p-3.5 rounded-2xl shadow-xl border border-gray-100 dark:border-slate-800 text-xs space-y-1.5 min-w-[230px]">
        <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-gray-100 dark:border-slate-800">
          <span className="font-extrabold text-gray-800 dark:text-slate-100 truncate">{row.label}</span>
          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${edgeBadgeClass(row.edgeTier)}`}>
            {row.edgeLabel}
          </span>
        </div>
        <div className="space-y-1 font-mono text-[11px]">
          <div className="flex justify-between gap-3">
            <span className="font-sans text-gray-500 dark:text-slate-400">Số lệnh (Thắng/Thua):</span>
            <span className="font-bold text-gray-800 dark:text-slate-100">
              {row.totalTrades} ({row.winCount}W / {row.lossCount}L)
            </span>
          </div>
          <div className="flex justify-between gap-3">
            <span className="font-sans text-gray-500 dark:text-slate-400">Win Rate:</span>
            <span className="font-bold text-indigo-600 dark:text-indigo-400">{row.winRate}%</span>
          </div>
          <div className="flex justify-between gap-3">
            <span className="font-sans text-gray-500 dark:text-slate-400">Profit Factor:</span>
            <span className="font-bold text-gray-800 dark:text-slate-100">{fmtFactor(row.profitFactor)}x</span>
          </div>
          <div className="flex justify-between gap-3">
            <span className="font-sans text-gray-500 dark:text-slate-400">Kỳ vọng / lệnh:</span>
            <span className={`font-black ${plColor(row.expectancyVnd)}`}>
              {row.expectancyVnd >= 0 ? '+' : ''}{fmtMoney(row.expectancyVnd)}đ ({row.expectancyPct >= 0 ? '+' : ''}{row.expectancyPct}%)
            </span>
          </div>
          <div className="flex justify-between gap-3 pt-1 border-t border-dashed border-gray-100 dark:border-slate-800">
            <span className="font-sans text-gray-500 dark:text-slate-400">Tổng Lãi/Lỗ:</span>
            <span className={`font-black ${plColor(row.netProfit)}`}>
              {row.netProfit >= 0 ? '+' : ''}{fmtMoney(row.netProfit)}đ
            </span>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* 1. LƯỚI 4 THẺ KPI TỔNG QUAN (WIN RATE, PROFIT FACTOR, EXPECTANCY, PAYOFF RATIO) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {/* KPI 1: Win Rate */}
        <div className="bg-gray-50/80 dark:bg-slate-800/40 p-3.5 rounded-2xl border border-gray-100 dark:border-slate-800">
          <span className="text-[11px] font-bold text-gray-400 dark:text-slate-400 uppercase tracking-wider">
            Tỷ Lệ Thắng (Win Rate)
          </span>
          <div className="mt-1 flex items-baseline gap-2">
            <span className={`text-xl font-black font-mono ${overall.winRate >= 50 ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}`}>
              {overall.winRate}%
            </span>
            <span className="text-xs font-mono text-gray-500 dark:text-slate-400">
              {overall.winCount}W / {overall.lossCount}L
            </span>
          </div>
          <p className="text-[11px] text-gray-400 dark:text-slate-500 mt-0.5">
            Chuỗi thắng max: <b className="text-emerald-600 dark:text-emerald-400">{overall.maxWinStreak}</b> · Thua max: <b className="text-rose-500">{overall.maxLossStreak}</b>
          </p>
        </div>

        {/* KPI 2: Profit Factor */}
        <div className="bg-gray-50/80 dark:bg-slate-800/40 p-3.5 rounded-2xl border border-gray-100 dark:border-slate-800">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] font-bold text-gray-400 dark:text-slate-400 uppercase tracking-wider">
              Profit Factor
            </span>
            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${edgeBadgeClass(overall.edgeTier)}`}>
              {overall.edgeLabel}
            </span>
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className={`text-xl font-black font-mono ${(overall.profitFactor === null || overall.profitFactor >= 1.25) ? 'text-emerald-600 dark:text-emerald-400' : (overall.profitFactor < 1 ? 'text-rose-600 dark:text-rose-400' : 'text-amber-600 dark:text-amber-400')}`}>
              {fmtFactor(overall.profitFactor)}x
            </span>
          </div>
          <p className="text-[11px] text-gray-400 dark:text-slate-500 mt-0.5 font-mono truncate">
            +{fmtMoney(overall.grossProfit)} / -{fmtMoney(overall.grossLoss)}
          </p>
        </div>

        {/* KPI 3: Expectancy (Kỳ vọng mỗi lệnh) */}
        <div className="bg-gray-50/80 dark:bg-slate-800/40 p-3.5 rounded-2xl border border-gray-100 dark:border-slate-800">
          <span className="text-[11px] font-bold text-gray-400 dark:text-slate-400 uppercase tracking-wider">
            Kỳ Vọng / Lệnh (Expectancy)
          </span>
          <div className="mt-1 flex items-baseline gap-1.5 flex-wrap">
            <span className={`text-xl font-black font-mono ${plColor(overall.expectancyVnd)}`}>
              {overall.expectancyVnd >= 0 ? '+' : ''}{fmtMoney(overall.expectancyVnd)}đ
            </span>
            <span className={`text-xs font-mono font-bold ${plColor(overall.expectancyPct)}`}>
              ({overall.expectancyPct >= 0 ? '+' : ''}{overall.expectancyPct}%)
            </span>
          </div>
          <p className="text-[11px] text-gray-400 dark:text-slate-500 mt-0.5">
            Trên tổng {overall.totalTrades} lệnh đã chốt
          </p>
        </div>

        {/* KPI 4: Lãi TB / Lỗ TB & Payoff Ratio */}
        <div className="bg-gray-50/80 dark:bg-slate-800/40 p-3.5 rounded-2xl border border-gray-100 dark:border-slate-800">
          <span className="text-[11px] font-bold text-gray-400 dark:text-slate-400 uppercase tracking-wider">
            Lãi TB / Lỗ TB (Payoff)
          </span>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-xl font-black font-mono text-indigo-600 dark:text-indigo-400">
              {fmtFactor(overall.payoffRatio)}x
            </span>
            <span className="text-[11px] font-mono text-gray-500 dark:text-slate-400">
              (+{overall.avgWinPct}% / -{overall.avgLossPct}%)
            </span>
          </div>
          <p className="text-[11px] text-gray-400 dark:text-slate-500 mt-0.5 font-mono truncate">
            +{fmtMoney(overall.avgWin)} / -{fmtMoney(overall.avgLoss)}
          </p>
        </div>
      </div>

      {/* 2. BỘ CHUYỂN CHIỀU PHÂN TÍCH (CHIẾN LƯỢC / NGÀNH / THÁNG) & CHỈ SỐ BIỂU ĐỒ */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="inline-flex items-center gap-1 bg-gray-100 dark:bg-slate-800/80 p-1 rounded-2xl border border-gray-200/70 dark:border-slate-700/60 text-xs flex-wrap">
          {DIMENSIONS.map(d => (
            <button
              key={d.id}
              type="button"
              onClick={() => setDimension(d.id)}
              className={`px-3 py-1.5 rounded-xl font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                dimension === d.id
                  ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-300 shadow-xs'
                  : 'text-gray-500 dark:text-slate-400 hover:text-gray-800 dark:hover:text-slate-200'
              }`}
            >
              <span>{d.icon}</span>
              <span>{d.label}</span>
            </button>
          ))}
        </div>

        <div className="inline-flex items-center gap-1 bg-gray-100 dark:bg-slate-800/80 p-1 rounded-xl border border-gray-200/70 dark:border-slate-700/60 text-[11px]">
          {CHART_METRICS.map(m => (
            <button
              key={m.id}
              type="button"
              onClick={() => setChartMetric(m.id)}
              className={`px-2.5 py-1 rounded-lg font-bold transition-all cursor-pointer ${
                chartMetric === m.id
                  ? 'bg-indigo-600 text-white shadow-2xs'
                  : 'text-gray-500 dark:text-slate-400 hover:text-gray-800 dark:hover:text-slate-200'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>

      {/* 3. BIỂU ĐỒ CỘT TRỰC QUAN THEO CHIỀU ĐANG CHỌN */}
      {activeRows.length > 0 && (
        <div className="h-[250px] w-full pt-1">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={activeRows} margin={{ top: 10, right: 12, left: 0, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={chartTheme.gridColor} />
              <XAxis
                dataKey="label"
                tickLine={false}
                axisLine={{ stroke: chartTheme.axisColor }}
                tick={{ fill: chartTheme.textMuted, fontSize: 11 }}
                interval={0}
                angle={activeRows.length > 6 ? -20 : 0}
                textAnchor={activeRows.length > 6 ? 'end' : 'middle'}
                height={activeRows.length > 6 ? 48 : 30}
              />
              <YAxis
                tickLine={false}
                axisLine={{ stroke: chartTheme.axisColor }}
                tick={{ fill: chartTheme.textMuted, fontSize: 11 }}
                tickFormatter={(val) => {
                  if (chartMetric === 'winRate') return `${val}%`;
                  const abs = Math.abs(val);
                  if (abs >= 1_000_000) return `${(val / 1_000_000).toFixed(1)}tr`;
                  if (abs >= 1_000) return `${(val / 1_000).toFixed(0)}k`;
                  return `${val}`;
                }}
              />
              <Tooltip content={<CustomTooltip />} />
              <ReferenceLine y={chartMetric === 'winRate' ? 50 : 0} stroke={chartTheme.isDark ? '#475569' : '#94a3b8'} strokeDasharray="4 4" />
              <Bar dataKey={chartMetric} radius={[8, 8, 4, 4]} maxBarSize={44}>
                {activeRows.map((entry) => {
                  const val = entry[chartMetric] ?? 0;
                  let fill = '#6366f1';
                  if (chartMetric === 'winRate') {
                    fill = val >= 55 ? '#10b981' : (val >= 45 ? '#f59e0b' : '#f43f5e');
                  } else {
                    fill = val >= 0 ? '#10b981' : '#f43f5e';
                  }
                  return <Cell key={entry.key} fill={fill} />;
                })}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}

      {/* 4. BẢNG PHÂN RÃ CHI TIẾT WIN RATE, PROFIT FACTOR & EXPECTANCY */}
      <div className="overflow-x-auto rounded-2xl border border-gray-100 dark:border-slate-800">
        <table className="w-full text-xs text-left">
          <thead>
            <tr className="bg-gray-50/80 dark:bg-slate-800/60 border-b border-gray-100 dark:border-slate-800 text-[10px] uppercase tracking-wider text-gray-500 dark:text-slate-400">
              <th className="py-2.5 px-3 font-bold">
                {dimension === 'strategy'
                  ? 'Chiến lược (Tag)'
                  : dimension === 'sector'
                  ? 'Nhóm ngành'
                  : dimension === 'discipline'
                  ? 'Kỷ luật & Tâm lý'
                  : 'Tháng'}
              </th>
              <th className="py-2.5 px-3 font-bold text-center">Lệnh (W/L)</th>
              <th className="py-2.5 px-3 font-bold text-right">Win Rate</th>
              <th className="py-2.5 px-3 font-bold text-right">Lãi TB</th>
              <th className="py-2.5 px-3 font-bold text-right">Lỗ TB</th>
              <th className="py-2.5 px-3 font-bold text-right">Payoff</th>
              <th className="py-2.5 px-3 font-bold text-right">Profit Factor</th>
              <th className="py-2.5 px-3 font-bold text-right">Kỳ vọng / lệnh</th>
              <th className="py-2.5 px-3 font-bold text-right">Tổng Lãi/Lỗ</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100 dark:divide-slate-800/70">
            {activeRows.map((row) => (
              <tr key={row.key} className="hover:bg-gray-50/70 dark:hover:bg-slate-800/40 transition-colors">
                <td className="py-2.5 px-3">
                  <div className="font-bold text-gray-800 dark:text-slate-100">{row.label}</div>
                  {row.symbols?.length > 0 && (
                    <div className="text-[10px] text-gray-400 dark:text-slate-500 truncate max-w-[180px]">
                      {row.symbols.slice(0, 5).join(', ')}{row.symbols.length > 5 ? ` +${row.symbols.length - 5}` : ''}
                    </div>
                  )}
                </td>
                <td className="py-2.5 px-3 text-center font-mono text-gray-600 dark:text-slate-300">
                  <span className="font-bold">{row.totalTrades}</span>{' '}
                  <span className="text-[10px] text-gray-400">({row.winCount}/{row.lossCount})</span>
                </td>
                <td className="py-2.5 px-3 text-right font-mono font-bold">
                  <span className={row.winRate >= 50 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500 dark:text-rose-400'}>
                    {row.winRate}%
                  </span>
                </td>
                <td className="py-2.5 px-3 text-right font-mono text-emerald-600 dark:text-emerald-400">
                  +{fmtMoney(row.avgWin)}
                  <div className="text-[10px] text-gray-400">+{row.avgWinPct}%</div>
                </td>
                <td className="py-2.5 px-3 text-right font-mono text-rose-500 dark:text-rose-400">
                  -{fmtMoney(row.avgLoss)}
                  <div className="text-[10px] text-gray-400">-{row.avgLossPct}%</div>
                </td>
                <td className="py-2.5 px-3 text-right font-mono font-bold text-gray-700 dark:text-slate-200">
                  {fmtFactor(row.payoffRatio)}x
                </td>
                <td className="py-2.5 px-3 text-right font-mono font-black">
                  <span className={(row.profitFactor === null || row.profitFactor >= 1.25) ? 'text-emerald-600 dark:text-emerald-400' : (row.profitFactor < 1 ? 'text-rose-500' : 'text-amber-600 dark:text-amber-400')}>
                    {fmtFactor(row.profitFactor)}x
                  </span>
                </td>
                <td className={`py-2.5 px-3 text-right font-mono font-black ${plColor(row.expectancyVnd)}`}>
                  {row.expectancyVnd >= 0 ? '+' : ''}{fmtMoney(row.expectancyVnd)}đ
                  <div className="text-[10px] font-semibold opacity-80">
                    {row.expectancyPct >= 0 ? '+' : ''}{row.expectancyPct}%
                  </div>
                </td>
                <td className={`py-2.5 px-3 text-right font-mono font-black ${plColor(row.netProfit)}`}>
                  {row.netProfit >= 0 ? '+' : ''}{fmtMoney(row.netProfit)}đ
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Huấn Luyện Viên Tâm Lý & Kỷ Luật AI (AI Trading Coach) */}
      <AiCopilotCard
        scope="trading_coach"
        entityKey={`trades_${sellOrders.length}`}
        title="AI Trading Coach — Phân Tích Tâm Lý & Kỷ Luật"
        subtitle="Đọc thống kê Win Rate, Expectancy cùng ghi chú & thẻ kỷ luật từng lệnh để phát hiện thiên kiến tâm lý lặp lại"
        buttonLabel="Phân tích kỷ luật bằng AI"
        buildContext={() => {
          const strategies = analytics?.byStrategy || [];
          const sortedStrat = [...strategies].sort((a, b) => (b.expectancyVnd || 0) - (a.expectancyVnd || 0));
          return {
            totalTrades: analytics?.overall?.totalTrades || sellOrders.length,
            winRate: analytics?.overall?.winRate || 0,
            profitFactor: analytics?.overall?.profitFactor ?? 0,
            payoffRatio: analytics?.overall?.payoffRatio ?? 0,
            expectancyVnd: analytics?.overall?.expectancyVnd || 0,
            bestTag: sortedStrat[0]?.label || '',
            worstTag: sortedStrat.length > 1 ? sortedStrat[sortedStrat.length - 1]?.label : '',
            byStrategy: sortedStrat.slice(0, 6).map(s => ({
              label: s.label,
              trades: s.totalTrades,
              winRate: s.winRate,
              profitFactor: s.profitFactor,
              expectancyPct: s.expectancyPct,
            })),
            byDiscipline: (analytics?.byDiscipline || []).slice(0, 6).map(d => ({
              label: d.label,
              trades: d.totalTrades,
              winRate: d.winRate,
              netProfit: d.netProfit,
            })),
            recentNotes: (sellOrders || [])
              .filter(s => s.note || (s.tags && s.tags.length > 0))
              .slice(0, 12)
              .map(s => ({
                symbol: s.symbol,
                pl: s.profitLoss,
                tags: s.tags || [],
                note: String(s.note || '').slice(0, 120),
              })),
          };
        }}
      />
    </div>
  );
}
