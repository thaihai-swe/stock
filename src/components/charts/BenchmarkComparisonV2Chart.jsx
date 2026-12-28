import { useEffect, useMemo, useState } from 'react';
import { Activity, ShieldAlert, TrendingDown, TrendingUp } from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Legend,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Badge, Card, EmptyState, Metric } from '../../shared/ui/index.js';
import { fetchDnseOhlc } from '../../utils/api.js';
import { computeBenchmarkComparison } from '../../utils/stockAnalytics.js';
import { TIMEFRAME_IDS, TIMEFRAME_PRESETS } from '../../utils/constants.js';
import { useChartTheme } from '../../utils/useChartTheme.js';

const BENCHMARK_TIMEFRAMES = TIMEFRAME_PRESETS.BENCHMARK;

export default function BenchmarkComparisonV2Chart({
  buyOrders = [],
  sellOrders = [],
  dividends = [],
  portfolio = [],
  marketPrices = {},
  fundamentalsMap = {},
}) {
  const [timeframe, setTimeframe] = useState(TIMEFRAME_IDS.ONE_YEAR);
  const [activeBenchmark, setActiveBenchmark] = useState('VNINDEX');
  const [showVn30Line, setShowVn30Line] = useState(true);
  const [vnindexCandles, setVnindexCandles] = useState(null);
  const [vn30Candles, setVn30Candles] = useState(null);
  const [symbolCandlesMap, setSymbolCandlesMap] = useState({});
  const [loading, setLoading] = useState(false);
  const chartTheme = useChartTheme();

  useEffect(() => {
    let alive = true;
    setLoading(true);
    const nowSec = Math.floor(Date.now() / 1000);
    const fromSec = nowSec - 3 * 365 * 86400;

    Promise.allSettled([
      fetchDnseOhlc({ symbol: 'VNINDEX', resolution: '1D', from: String(fromSec), to: String(nowSec) }),
      fetchDnseOhlc({ symbol: 'VN30', resolution: '1D', from: String(fromSec), to: String(nowSec) }),
    ])
      .then(([vniRes, vn30Res]) => {
        if (!alive) return;
        if (vniRes.status === 'fulfilled') {
          const d = vniRes.value?.data?.t?.length ? vniRes.value.data : vniRes.value?.t?.length ? vniRes.value : null;
          if (d) setVnindexCandles(d);
        }
        if (vn30Res.status === 'fulfilled') {
          const d30 = vn30Res.value?.data?.t?.length ? vn30Res.value.data : vn30Res.value?.t?.length ? vn30Res.value : null;
          if (d30) setVn30Candles(d30);
        }
      })
      .finally(() => {
        if (alive) setLoading(false);
      });

    return () => { alive = false; };
  }, []);

  const holdingSymbolsKey = useMemo(() => {
    return (portfolio || [])
      .filter(p => p && p.symbol && p.totalQty > 0)
      .sort((a, b) => (b.totalCost || 0) - (a.totalCost || 0))
      .slice(0, 10)
      .map(p => p.symbol.toUpperCase())
      .join(',');
  }, [portfolio]);

  useEffect(() => {
    if (!holdingSymbolsKey) return;
    let alive = true;
    const symbols = holdingSymbolsKey.split(',').filter(Boolean);
    const nowSec = Math.floor(Date.now() / 1000);
    const fromSec = nowSec - 3 * 365 * 86400;

    Promise.allSettled(
      symbols.map(sym =>
        fetchDnseOhlc({ symbol: sym, type: 'stock', resolution: '1D', from: String(fromSec), to: String(nowSec) })
          .then(res => ({ sym, data: res?.data?.t?.length ? res.data : res?.t?.length ? res : null }))
      )
    ).then(results => {
      if (!alive) return;
      const nextMap = {};
      results.forEach(r => {
        if (r.status === 'fulfilled' && r.value?.data) nextMap[r.value.sym] = r.value.data;
      });
      if (Object.keys(nextMap).length > 0) setSymbolCandlesMap(nextMap);
    });

    return () => { alive = false; };
  }, [holdingSymbolsKey]);

  const { timeline = [], summary = {} } = useMemo(
    () =>
      computeBenchmarkComparison({
        buyOrders,
        sellOrders,
        dividends,
        portfolio,
        marketPrices,
        fundamentalsMap,
        vnindexData: vnindexCandles,
        vn30Data: vn30Candles,
        symbolCandlesMap,
        activeBenchmark,
        timeframe,
      }),
    [buyOrders, sellOrders, dividends, portfolio, marketPrices, fundamentalsMap, vnindexCandles, vn30Candles, symbolCandlesMap, activeBenchmark, timeframe]
  );

  const {
    hasVn30 = false,
    portfolioReturn = 0,
    benchmarkReturn = 0,
    alpha = 0,
    jensensAlpha = 0,
    portfolioBeta = 1.0,
    correlation = 1.0,
    informationRatio = 0,
    maxDrawdownPortfolio = 0,
    maxDrawdownBenchmark = 0,
    monthlyWinRatePct = 0,
    winningMonths = 0,
    totalMonths = 0,
  } = summary;

  const activeLabel = activeBenchmark === 'VN30' ? 'VN30' : 'VN-Index';
  const benchmarkKey = activeBenchmark === 'VN30' && hasVn30 ? 'vn30Pct' : 'vnindexPct';

  return (
    <div className="space-y-4">
      <Card
        title="Biểu Đồ Đường Tăng Trưởng NAV vs VN-Index / VN30"
        subtitle="So sánh đường cong % lợi nhuận tích lũy theo thời gian thực cùng Alpha, Beta & Max Drawdown"
        icon={Activity}
        badge={
          <Badge tone={alpha >= 0 ? 'positive' : 'negative'}>
            Alpha {alpha >= 0 ? '+' : ''}{alpha}% vs {activeLabel}
          </Badge>
        }
        action={
          <div className="flex items-center gap-2 flex-wrap">
            <div className="inline-flex p-0.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold">
              {['VNINDEX', 'VN30'].map(bm => (
                <button
                  key={bm}
                  type="button"
                  disabled={bm === 'VN30' && !hasVn30}
                  onClick={() => setActiveBenchmark(bm)}
                  className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer disabled:opacity-40 ${
                    activeBenchmark === bm
                      ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-300 shadow-2xs'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {bm === 'VNINDEX' ? 'VN-Index' : 'VN30'}
                </button>
              ))}
            </div>
            <div className="inline-flex p-0.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-[11px] font-bold">
              {BENCHMARK_TIMEFRAMES.map(tf => (
                <button
                  key={tf.id}
                  type="button"
                  onClick={() => setTimeframe(tf.id)}
                  className={`px-2 py-1 rounded-lg transition-all cursor-pointer ${
                    timeframe === tf.id
                      ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-300 shadow-2xs'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {tf.label}
                </button>
              ))}
            </div>
          </div>
        }
      >
        {/* 4 KPI So Sánh */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-5">
          <Metric
            label="Lợi Nhuận Danh Mục"
            value={`${portfolioReturn >= 0 ? '+' : ''}${portfolioReturn}%`}
            delta={`${activeLabel}: ${benchmarkReturn >= 0 ? '+' : ''}${benchmarkReturn}%`}
            deltaTone={portfolioReturn >= benchmarkReturn ? 'positive' : 'negative'}
            icon={portfolioReturn >= 0 ? TrendingUp : TrendingDown}
          />
          <Metric
            label={`Vượt Trội (Alpha vs ${activeLabel})`}
            value={`${alpha >= 0 ? '+' : ''}${alpha}%`}
            delta={`Jensen's α: ${jensensAlpha >= 0 ? '+' : ''}${jensensAlpha}%`}
            deltaTone={alpha >= 0 ? 'positive' : 'negative'}
            subtext={`Thắng ${winningMonths}/${totalMonths} tháng (${monthlyWinRatePct}%)`}
          />
          <Metric
            label="Beta & Tương Quan"
            value={portfolioBeta.toFixed(2)}
            delta={`Corr ${correlation.toFixed(2)} · IR ${informationRatio.toFixed(2)}`}
            deltaTone="info"
            subtext={portfolioBeta > 1.1 ? 'Biến động cao hơn TT' : portfolioBeta < 0.85 ? 'Phòng thủ tốt' : 'Sát thị trường'}
          />
          <Metric
            label="Sụt Giảm Tối Đa (MDD)"
            value={`-${Math.abs(maxDrawdownPortfolio).toFixed(1)}%`}
            delta={`${activeLabel}: -${Math.abs(maxDrawdownBenchmark).toFixed(1)}%`}
            deltaTone={Math.abs(maxDrawdownPortfolio) <= Math.abs(maxDrawdownBenchmark) ? 'positive' : 'negative'}
            icon={ShieldAlert}
          />
        </div>

        {/* Toggle VN30 overlay */}
        {hasVn30 && activeBenchmark === 'VNINDEX' && (
          <div className="flex justify-end mb-2">
            <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400 cursor-pointer">
              <input
                type="checkbox"
                checked={showVn30Line}
                onChange={e => setShowVn30Line(e.target.checked)}
                className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              Hiện thêm đường tham chiếu VN30
            </label>
          </div>
        )}

        {/* AreaChart */}
        {loading && timeline.length === 0 ? (
          <div className="h-72 flex items-center justify-center text-xs text-slate-400 animate-pulse">
            Đang tải dữ liệu nến VN-Index &amp; VN30...
          </div>
        ) : timeline.length < 2 ? (
          <EmptyState
            icon={Activity}
            title="Chưa đủ dữ liệu lịch sử để vẽ đường cong NAV"
            description="Cần ít nhất 2 phiên giao dịch trong kỳ đã chọn."
          />
        ) : (
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={timeline} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="navPortGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#6366f1" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#6366f1" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke={chartTheme.grid} vertical={false} />
                <XAxis
                  dataKey="date"
                  tick={{ fontSize: 10, fill: chartTheme.text }}
                  minTickGap={28}
                  tickFormatter={d => (typeof d === 'string' && d.length >= 10 ? `${d.slice(8, 10)}/${d.slice(5, 7)}` : d)}
                />
                <YAxis
                  tick={{ fontSize: 10, fill: chartTheme.text }}
                  tickFormatter={v => `${v >= 0 ? '+' : ''}${v}%`}
                />
                <ReferenceLine y={0} stroke={chartTheme.grid} strokeDasharray="4 4" />
                <Tooltip
                  contentStyle={{
                    backgroundColor: chartTheme.tooltipBg,
                    borderColor: chartTheme.tooltipBorder,
                    borderRadius: '12px',
                    fontSize: '12px',
                  }}
                  formatter={(val, name) => [`${val >= 0 ? '+' : ''}${Number(val).toFixed(2)}%`, name]}
                />
                <Legend wrapperStyle={{ fontSize: '11px', fontWeight: 600 }} />
                <Area
                  type="monotone"
                  dataKey="portfolioPct"
                  name="Danh mục của bạn"
                  stroke="#6366f1"
                  strokeWidth={2.5}
                  fill="url(#navPortGrad)"
                  dot={false}
                />
                <Area
                  type="monotone"
                  dataKey={benchmarkKey}
                  name={activeLabel}
                  stroke="#f59e0b"
                  strokeWidth={2}
                  fill="none"
                  dot={false}
                />
                {hasVn30 && activeBenchmark === 'VNINDEX' && showVn30Line && (
                  <Area
                    type="monotone"
                    dataKey="vn30Pct"
                    name="VN30"
                    stroke="#10b981"
                    strokeWidth={1.5}
                    strokeDasharray="4 3"
                    fill="none"
                    dot={false}
                  />
                )}
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </Card>
    </div>
  );
}
