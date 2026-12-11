import { useState, useEffect, useMemo } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  ReferenceLine,
  CartesianGrid,
} from 'recharts';
import { fetchDnseOhlc } from '../../utils/api.js';
import { computeBenchmarkComparison } from '../../utils/stockAnalytics.js';
import { useChartTheme } from '../../utils/useChartTheme.js';
import { fmtMoney } from '../../utils/format.js';
import { TIMEFRAME_PRESETS, TIMEFRAME_IDS } from '../../utils/constants.js';

const BENCHMARK_TIMEFRAMES = TIMEFRAME_PRESETS.BENCHMARK;

export default function BenchmarkComparisonChart({
  buyOrders = [],
  sellOrders = [],
  dividends = [],
  portfolio = [],
  marketPrices = {},
  fundamentalsMap = {},
}) {
  const [timeframe, setTimeframe] = useState(TIMEFRAME_IDS['1Y']);
  const [activeBenchmark, setActiveBenchmark] = useState('VNINDEX'); // 'VNINDEX' | 'VN30'
  const [showVn30Line, setShowVn30Line] = useState(true);
  const [vnindexCandles, setVnindexCandles] = useState(null);
  const [vn30Candles, setVn30Candles] = useState(null);
  const [symbolCandlesMap, setSymbolCandlesMap] = useState({});
  const [loading, setLoading] = useState(false);
  const chartTheme = useChartTheme();

  // Tải song song dữ liệu nến ngày VN-Index & VN30 từ DNSE API
  useEffect(() => {
    let isMounted = true;
    setLoading(true);

    const nowSec = Math.floor(Date.now() / 1000);
    const fromSec = nowSec - (3 * 365 * 86400);

    Promise.allSettled([
      fetchDnseOhlc({ symbol: 'VNINDEX', resolution: '1D', from: String(fromSec), to: String(nowSec) }),
      fetchDnseOhlc({ symbol: 'VN30', resolution: '1D', from: String(fromSec), to: String(nowSec) }),
    ])
      .then(([vniRes, vn30Res]) => {
        if (!isMounted) return;
        if (vniRes.status === 'fulfilled') {
          const d = vniRes.value?.data?.t?.length ? vniRes.value.data : (vniRes.value?.t?.length ? vniRes.value : null);
          if (d) setVnindexCandles(d);
        }
        if (vn30Res.status === 'fulfilled') {
          const d30 = vn30Res.value?.data?.t?.length ? vn30Res.value.data : (vn30Res.value?.t?.length ? vn30Res.value : null);
          if (d30) setVn30Candles(d30);
        }
      })
      .finally(() => {
        if (isMounted) setLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, []);

  // Tải nến ngày của các mã đang nắm giữ (tối đa 10 mã lớn nhất) để tái tạo đường lợi nhuận thực & Tracking Error chính xác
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
    let isMounted = true;
    const symbols = holdingSymbolsKey.split(',').filter(Boolean);
    const nowSec = Math.floor(Date.now() / 1000);
    const fromSec = nowSec - (3 * 365 * 86400);

    Promise.allSettled(
      symbols.map(sym =>
        fetchDnseOhlc({
          symbol: sym,
          type: 'stock',
          resolution: '1D',
          from: String(fromSec),
          to: String(nowSec),
        }).then(res => ({ sym, data: res?.data?.t?.length ? res.data : (res?.t?.length ? res : null) }))
      )
    ).then((results) => {
      if (!isMounted) return;
      const nextMap = {};
      results.forEach((r) => {
        if (r.status === 'fulfilled' && r.value?.data) {
          nextMap[r.value.sym] = r.value.data;
        }
      });
      if (Object.keys(nextMap).length > 0) {
        setSymbolCandlesMap(nextMap);
      }
    });

    return () => {
      isMounted = false;
    };
  }, [holdingSymbolsKey]);

  // Tính toán chuỗi dữ liệu đối chiếu và toàn bộ chỉ số định lượng
  const comparisonData = useMemo(() => {
    return computeBenchmarkComparison({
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
    });
  }, [
    buyOrders,
    sellOrders,
    dividends,
    portfolio,
    marketPrices,
    fundamentalsMap,
    vnindexCandles,
    vn30Candles,
    symbolCandlesMap,
    activeBenchmark,
    timeframe,
  ]);

  const { timeline = [], summary = {} } = comparisonData;

  const {
    hasVn30 = false,
    hasRealSymbolPath = false,
    portfolioReturn = 0,
    benchmarkReturn = 0,
    vnindexReturn = 0,
    vn30Return = null,
    alpha = 0,
    jensensAlpha = 0,
    outperformed = false,
    portfolioBeta = 1.0,
    correlation = 1.0,
    trackingError = 0,
    informationRatio = 0,
    winRateDaysPct = 100,
    dailyWinRatePct = 0,
    dailyWins = 0,
    dailyTotal = 0,
    monthlyWinRatePct = 0,
    winningMonths = 0,
    totalMonths = 0,
    maxDrawdownPortfolio = 0,
    maxDrawdownBenchmark = 0,
    initialVnindex = 0,
    latestVnindex = 0,
    initialVn30 = null,
    latestVn30 = null,
    vsVnindex = null,
    vsVn30 = null,
  } = summary;

  const activeLabel = summary.activeBenchmark === 'VN30' ? 'VN30' : 'VN-Index';

  // Custom Tooltip hiển thị Danh mục, VN-Index, VN30 và Alpha
  const CustomTooltip = ({ active, payload }) => {
    if (!active || !payload || !payload.length) return null;
    const d = payload[0].payload;
    const isOutperforming = d.alpha >= 0;

    return (
      <div className="bg-white dark:bg-slate-900 p-3.5 rounded-2xl shadow-xl border border-gray-100 dark:border-slate-800 text-xs space-y-1.5 min-w-[240px]">
        <div className="flex items-center justify-between pb-1.5 border-b border-gray-100 dark:border-slate-800">
          <span className="font-extrabold text-gray-800 dark:text-slate-100 text-sm">
            📅 {d.date}
          </span>
          <span
            className={`text-[10px] font-black px-2 py-0.5 rounded-full ${
              isOutperforming
                ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/50'
                : 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800/50'
            }`}
          >
            {isOutperforming ? `🏆 Thắng ${activeLabel}` : `⚠️ Kém ${activeLabel}`}
          </span>
        </div>

        <div className="space-y-1 pt-1">
          <div className="flex items-center justify-between gap-3">
            <span className="text-indigo-600 dark:text-indigo-400 font-bold flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-indigo-600 dark:bg-indigo-400 inline-block" />
              Danh mục của bạn:
            </span>
            <span className={`font-mono font-black ${d.portfolioReturn >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
              {d.portfolioReturn >= 0 ? '+' : ''}{d.portfolioReturn.toFixed(2)}%
            </span>
          </div>

          <div className="flex items-center justify-between gap-3">
            <span className="text-amber-600 dark:text-amber-400 font-bold flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-500 inline-block" />
              VN-Index:
            </span>
            <span className="font-mono font-bold text-gray-700 dark:text-slate-300">
              {d.vnindexPoint?.toLocaleString()} ({d.vnindexReturn >= 0 ? '+' : ''}{d.vnindexReturn.toFixed(2)}%)
            </span>
          </div>

          {d.vn30Return != null && (
            <div className="flex items-center justify-between gap-3">
              <span className="text-cyan-600 dark:text-cyan-400 font-bold flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-cyan-500 inline-block" />
                VN30:
              </span>
              <span className="font-mono font-bold text-gray-700 dark:text-slate-300">
                {d.vn30Point?.toLocaleString()} ({d.vn30Return >= 0 ? '+' : ''}{d.vn30Return.toFixed(2)}%)
              </span>
            </div>
          )}

          <div className="flex items-center justify-between gap-3 pt-1 border-t border-dashed border-gray-100 dark:border-slate-800 text-[11px]">
            <span className="text-gray-400 dark:text-slate-500">Chênh lệch vs {activeLabel}:</span>
            <span className={`font-mono font-black ${d.alpha >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
              {d.alpha >= 0 ? '+' : ''}{d.alpha.toFixed(2)}%
            </span>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* 1. THANH ĐIỀU HƯỚNG CHU KỲ & CHỌN BENCHMARK (VN-INDEX / VN30) */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-2 flex-wrap">
          <div className="inline-flex items-center gap-1 bg-gray-100 dark:bg-slate-800/80 p-1 rounded-2xl border border-gray-200/70 dark:border-slate-700/60 text-xs">
            {BENCHMARK_TIMEFRAMES.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setTimeframe(p.id)}
                className={`px-3 py-1.5 rounded-xl font-bold transition-all cursor-pointer ${
                  timeframe === p.id
                    ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-300 shadow-xs'
                    : 'text-gray-500 dark:text-slate-400 hover:text-gray-800 dark:hover:text-slate-200'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          {/* Chọn chỉ số chuẩn để đo Alpha / Beta / Tracking Error */}
          <div className="inline-flex items-center gap-1 bg-gray-100 dark:bg-slate-800/80 p-1 rounded-2xl border border-gray-200/70 dark:border-slate-700/60 text-xs">
            <button
              type="button"
              onClick={() => setActiveBenchmark('VNINDEX')}
              className={`px-3 py-1.5 rounded-xl font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                activeBenchmark === 'VNINDEX'
                  ? 'bg-amber-500 text-white shadow-xs'
                  : 'text-gray-600 dark:text-slate-400 hover:text-gray-800 dark:hover:text-slate-200'
              }`}
            >
              <span>VN-Index</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveBenchmark('VN30');
                setShowVn30Line(true);
              }}
              disabled={!hasVn30}
              className={`px-3 py-1.5 rounded-xl font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                activeBenchmark === 'VN30'
                  ? 'bg-cyan-600 text-white shadow-xs'
                  : 'text-gray-600 dark:text-slate-400 hover:text-gray-800 dark:hover:text-slate-200 disabled:opacity-40 disabled:cursor-not-allowed'
              }`}
            >
              <span>VN30</span>
            </button>
          </div>

          {hasVn30 && activeBenchmark === 'VNINDEX' && (
            <button
              type="button"
              onClick={() => setShowVn30Line(v => !v)}
              className={`text-[11px] font-bold px-2.5 py-1.5 rounded-xl border transition-all cursor-pointer ${
                showVn30Line
                  ? 'bg-cyan-50 dark:bg-cyan-950/40 text-cyan-700 dark:text-cyan-300 border-cyan-200 dark:border-cyan-800/60'
                  : 'bg-white dark:bg-slate-800 text-gray-400 border-gray-200 dark:border-slate-700'
              }`}
            >
              {showVn30Line ? '✓ Hiện đường VN30' : '+ Hiện đường VN30'}
            </button>
          )}

          {loading && (
            <span className="text-[11px] text-gray-400 dark:text-slate-500 animate-pulse flex items-center gap-1">
              <span>⏳</span> Đang đồng bộ VN-Index & VN30...
            </span>
          )}
        </div>

        {/* Huy hiệu kết luận tổng quát */}
        <div className="flex items-center gap-2 flex-wrap">
          <span
            className={`text-xs font-black px-3 py-1 rounded-xl border flex items-center gap-1.5 ${
              outperformed
                ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/60'
                : 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800/60'
            }`}
          >
            <span>{outperformed ? '🏆' : '⚠️'}</span>
            <span>
              vs {activeLabel}: {alpha >= 0 ? '+' : ''}{alpha.toFixed(2)}%
            </span>
          </span>
        </div>
      </div>

      {/* 2. LƯỚI 5 THẺ KPI ĐỊNH LƯỢNG (LỢI NHUẬN, ALPHA, BETA, TRACKING ERROR, TỶ LỆ THẮNG TT) */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        {/* KPI 1: Lợi nhuận Danh mục vs Benchmark */}
        <div className="bg-gray-50/80 dark:bg-slate-800/40 p-3.5 rounded-2xl border border-gray-100 dark:border-slate-800">
          <span className="text-[11px] font-bold text-gray-400 dark:text-slate-400 flex items-center gap-1.5 uppercase tracking-wider">
            <span className="w-2 h-2 rounded-full bg-indigo-600 dark:bg-indigo-400" />
            Danh Mục vs {activeLabel}
          </span>
          <div className="mt-1 flex items-baseline gap-2 flex-wrap">
            <span className={`text-lg sm:text-xl font-black font-mono ${portfolioReturn >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
              {portfolioReturn >= 0 ? '+' : ''}{portfolioReturn.toFixed(2)}%
            </span>
            <span className="text-xs font-mono font-bold text-amber-600 dark:text-amber-400">
              / {benchmarkReturn >= 0 ? '+' : ''}{benchmarkReturn.toFixed(2)}%
            </span>
          </div>
          <p className="text-[11px] text-gray-400 dark:text-slate-500 mt-0.5 truncate" title={`Vốn thực tối đa: ${fmtMoney(summary.totalInvested || 0)}đ`}>
            Vốn tối đa: {fmtMoney(summary.totalInvested || 0)}đ
          </p>
        </div>

        {/* KPI 2: Thặng dư & Jensen's Alpha */}
        <div className="bg-gray-50/80 dark:bg-slate-800/40 p-3.5 rounded-2xl border border-gray-100 dark:border-slate-800">
          <span className="text-[11px] font-bold text-gray-400 dark:text-slate-400 uppercase tracking-wider">
            Alpha (α) · Jensen
          </span>
          <div className="mt-1 flex items-baseline gap-1.5">
            <span className={`text-lg sm:text-xl font-black font-mono ${alpha >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
              {alpha >= 0 ? '+' : ''}{alpha.toFixed(2)}%
            </span>
          </div>
          <p className="text-[11px] text-gray-400 dark:text-slate-500 mt-0.5 font-mono">
            Jensen α: {jensensAlpha >= 0 ? '+' : ''}{jensensAlpha.toFixed(2)}%
          </p>
        </div>

        {/* KPI 3: Beta & Tương quan */}
        <div className="bg-gray-50/80 dark:bg-slate-800/40 p-3.5 rounded-2xl border border-gray-100 dark:border-slate-800">
          <span className="text-[11px] font-bold text-gray-400 dark:text-slate-400 uppercase tracking-wider">
            Beta (β) & Corr (r)
          </span>
          <div className="mt-1 flex items-baseline gap-1.5">
            <span className="text-lg sm:text-xl font-black font-mono text-gray-800 dark:text-slate-100">
              {portfolioBeta}x
            </span>
            <span className="text-xs text-gray-400 dark:text-slate-500 font-mono">
              (r = {correlation})
            </span>
          </div>
          <p className="text-[11px] text-gray-400 dark:text-slate-500 mt-0.5">
            {portfolioBeta > 1.1 ? 'Nhạy hơn thị trường' : (portfolioBeta < 0.9 ? 'Phòng thủ êm hơn TT' : 'Biến động sát TT')}
          </p>
        </div>

        {/* KPI 4: Tracking Error & Information Ratio */}
        <div className="bg-gray-50/80 dark:bg-slate-800/40 p-3.5 rounded-2xl border border-gray-100 dark:border-slate-800">
          <span className="text-[11px] font-bold text-gray-400 dark:text-slate-400 uppercase tracking-wider">
            Tracking Error & IR
          </span>
          <div className="mt-1 flex items-baseline gap-1.5">
            <span className="text-lg sm:text-xl font-black font-mono text-gray-800 dark:text-slate-100">
              {trackingError.toFixed(1)}%
            </span>
            <span className={`text-xs font-mono font-bold ${informationRatio >= 0.5 ? 'text-emerald-600 dark:text-emerald-400' : (informationRatio < 0 ? 'text-rose-500' : 'text-gray-500 dark:text-slate-400')}`}>
              IR {informationRatio >= 0 ? '+' : ''}{informationRatio}
            </span>
          </div>
          <p className="text-[11px] text-gray-400 dark:text-slate-500 mt-0.5">
            {trackingError <= 8 ? 'Bám sát chỉ số' : (trackingError <= 18 ? 'Quản trị chủ động' : 'Độ lệch chủ động cao')}
          </p>
        </div>

        {/* KPI 5: Tỷ lệ thắng so với thị trường */}
        <div className="col-span-2 md:col-span-1 bg-gray-50/80 dark:bg-slate-800/40 p-3.5 rounded-2xl border border-gray-100 dark:border-slate-800">
          <span className="text-[11px] font-bold text-gray-400 dark:text-slate-400 uppercase tracking-wider">
            Tỷ Lệ Thắng {activeLabel}
          </span>
          <div className="mt-1 flex items-baseline gap-1.5">
            <span className={`text-lg sm:text-xl font-black font-mono ${monthlyWinRatePct >= 50 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
              {monthlyWinRatePct.toFixed(0)}%
            </span>
            <span className="text-[11px] text-gray-400 dark:text-slate-500 font-mono">
              ({winningMonths}/{totalMonths} tháng)
            </span>
          </div>
          <p className="text-[11px] text-gray-400 dark:text-slate-500 mt-0.5 font-mono">
            Phiên: {dailyWinRatePct}% ({dailyWins}/{dailyTotal})
          </p>
        </div>
      </div>

      {/* 3. BIỂU ĐỒ RECHARTS DIỆN TÍCH & ĐƯỜNG (DANH MỤC vs VN-INDEX vs VN30) */}
      <div className="h-[340px] sm:h-[380px] w-full pt-2">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={timeline} margin={{ top: 10, right: 10, left: -15, bottom: 0 }}>
            <defs>
              <linearGradient id="portfolioGradient" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor={chartTheme.primaryLine || '#6366f1'} stopOpacity={0.35} />
                <stop offset="95%" stopColor={chartTheme.primaryLine || '#6366f1'} stopOpacity={0.0} />
              </linearGradient>
            </defs>

            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={chartTheme.gridColor} />

            <XAxis
              dataKey="dateLabel"
              tickLine={false}
              axisLine={{ stroke: chartTheme.axisColor }}
              tick={{ fill: chartTheme.textMuted, fontSize: 11 }}
              minTickGap={25}
            />

            <YAxis
              tickLine={false}
              axisLine={{ stroke: chartTheme.axisColor }}
              tick={{ fill: chartTheme.textMuted, fontSize: 11 }}
              tickFormatter={(val) => `${val >= 0 ? '+' : ''}${val}%`}
              domain={['auto', 'auto']}
            />

            <Tooltip content={<CustomTooltip />} />

            <Legend
              verticalAlign="top"
              align="right"
              wrapperStyle={{ paddingBottom: '12px', fontSize: '12px', fontWeight: 'bold' }}
            />

            <ReferenceLine
              y={0}
              stroke={chartTheme.isDark ? '#475569' : '#94a3b8'}
              strokeDasharray="4 4"
              strokeWidth={1.5}
            />

            {/* 1. Đường VN-Index */}
            <Area
              type="monotone"
              dataKey="vnindexReturn"
              name="VN-Index"
              stroke="#f59e0b"
              strokeWidth={activeBenchmark === 'VNINDEX' ? 2.4 : 1.7}
              strokeDasharray={activeBenchmark === 'VNINDEX' ? undefined : '4 3'}
              fill="transparent"
              dot={false}
              activeDot={{ r: 5, fill: '#f59e0b' }}
            />

            {/* 2. Đường VN30 */}
            {hasVn30 && showVn30Line && (
              <Area
                type="monotone"
                dataKey="vn30Return"
                name="VN30 (Blue-chips)"
                stroke="#06b6d4"
                strokeWidth={activeBenchmark === 'VN30' ? 2.4 : 1.7}
                strokeDasharray={activeBenchmark === 'VN30' ? undefined : '5 3'}
                fill="transparent"
                dot={false}
                activeDot={{ r: 5, fill: '#06b6d4' }}
              />
            )}

            {/* 3. Đường Danh Mục Đầu Tư Của Bạn */}
            <Area
              type="monotone"
              dataKey="portfolioReturn"
              name="Danh mục của bạn"
              stroke={chartTheme.primaryLine || '#6366f1'}
              strokeWidth={2.8}
              fill="url(#portfolioGradient)"
              dot={false}
              activeDot={{ r: 6, fill: chartTheme.primaryLine || '#6366f1' }}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>

      {/* 4. BẢNG ĐỐI CHIẾU NHANH VN-INDEX vs VN30 */}
      {hasVn30 && vsVnindex && vsVn30 && (
        <div className="overflow-x-auto rounded-2xl border border-gray-100 dark:border-slate-800 bg-gray-50/50 dark:bg-slate-800/30">
          <table className="w-full text-xs text-left">
            <thead>
              <tr className="border-b border-gray-100 dark:border-slate-800 text-[10px] uppercase tracking-wider text-gray-400 dark:text-slate-500">
                <th className="py-2 px-3 font-bold">Chỉ số chuẩn</th>
                <th className="py-2 px-3 font-bold text-right">Điểm số</th>
                <th className="py-2 px-3 font-bold text-right">Lợi nhuận</th>
                <th className="py-2 px-3 font-bold text-right">Alpha (α)</th>
                <th className="py-2 px-3 font-bold text-right">Beta (β)</th>
                <th className="py-2 px-3 font-bold text-right">Tracking Error</th>
                <th className="py-2 px-3 font-bold text-right">Info Ratio</th>
                <th className="py-2 px-3 font-bold text-right">Thắng TT (Tháng)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-slate-800/70 font-mono">
              <tr className={activeBenchmark === 'VNINDEX' ? 'bg-amber-50/40 dark:bg-amber-950/20' : ''}>
                <td className="py-2 px-3 font-sans font-bold text-amber-600 dark:text-amber-400">
                  ● VN-Index
                </td>
                <td className="py-2 px-3 text-right text-gray-600 dark:text-slate-300">
                  {initialVnindex?.toFixed(0)} → {latestVnindex?.toFixed(0)}
                </td>
                <td className={`py-2 px-3 text-right font-bold ${vnindexReturn >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'}`}>
                  {vnindexReturn >= 0 ? '+' : ''}{vnindexReturn.toFixed(2)}%
                </td>
                <td className={`py-2 px-3 text-right font-black ${vsVnindex.excessReturn >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'}`}>
                  {vsVnindex.excessReturn >= 0 ? '+' : ''}{vsVnindex.excessReturn.toFixed(2)}%
                </td>
                <td className="py-2 px-3 text-right text-gray-700 dark:text-slate-200">{vsVnindex.realizedBeta}x</td>
                <td className="py-2 px-3 text-right text-gray-700 dark:text-slate-200">{vsVnindex.trackingError.toFixed(1)}%</td>
                <td className="py-2 px-3 text-right text-gray-700 dark:text-slate-200">
                  {vsVnindex.informationRatio >= 0 ? '+' : ''}{vsVnindex.informationRatio}
                </td>
                <td className="py-2 px-3 text-right font-bold text-gray-700 dark:text-slate-200">
                  {vsVnindex.monthlyWinRatePct}% ({vsVnindex.winningMonths}/{vsVnindex.totalMonths})
                </td>
              </tr>
              <tr className={activeBenchmark === 'VN30' ? 'bg-cyan-50/40 dark:bg-cyan-950/20' : ''}>
                <td className="py-2 px-3 font-sans font-bold text-cyan-600 dark:text-cyan-400">
                  ● VN30
                </td>
                <td className="py-2 px-3 text-right text-gray-600 dark:text-slate-300">
                  {initialVn30?.toFixed(0)} → {latestVn30?.toFixed(0)}
                </td>
                <td className={`py-2 px-3 text-right font-bold ${(vn30Return ?? 0) >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'}`}>
                  {(vn30Return ?? 0) >= 0 ? '+' : ''}{(vn30Return ?? 0).toFixed(2)}%
                </td>
                <td className={`py-2 px-3 text-right font-black ${vsVn30.excessReturn >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'}`}>
                  {vsVn30.excessReturn >= 0 ? '+' : ''}{vsVn30.excessReturn.toFixed(2)}%
                </td>
                <td className="py-2 px-3 text-right text-gray-700 dark:text-slate-200">{vsVn30.realizedBeta}x</td>
                <td className="py-2 px-3 text-right text-gray-700 dark:text-slate-200">{vsVn30.trackingError.toFixed(1)}%</td>
                <td className="py-2 px-3 text-right text-gray-700 dark:text-slate-200">
                  {vsVn30.informationRatio >= 0 ? '+' : ''}{vsVn30.informationRatio}
                </td>
                <td className="py-2 px-3 text-right font-bold text-gray-700 dark:text-slate-200">
                  {vsVn30.monthlyWinRatePct}% ({vsVn30.winningMonths}/{vsVn30.totalMonths})
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      )}

      {/* 5. FOOTER: DRAWDOWN & CHẾ ĐỘ ĐƯỜNG CONG */}
      <div className="pt-3 border-t border-gray-100 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
        <div className="flex items-center gap-2 text-gray-500 dark:text-slate-400">
          <span className="text-base">🎯</span>
          <span>
            Phiên dẫn trước lũy kế: <b className="text-gray-800 dark:text-slate-100">{winRateDaysPct}%</b>
          </span>
        </div>

        <div className="flex items-center gap-2 text-gray-500 dark:text-slate-400">
          <span className="text-base">📉</span>
          <span>
            Max Drawdown:{' '}
            <b className="text-gray-800 dark:text-slate-100">
              DM -{maxDrawdownPortfolio}% / {activeLabel} -{maxDrawdownBenchmark}%
            </b>
          </span>
        </div>

        <div className="flex items-center gap-2 text-gray-400 dark:text-slate-500 sm:justify-end">
          <span>{hasRealSymbolPath ? '📡' : '💡'}</span>
          <span>
            {hasRealSymbolPath
              ? 'Đường cong theo nến thực rổ cổ phiếu (0% tại T0).'
              : 'Chuẩn hóa 0.00% tại mốc bắt đầu chu kỳ.'}
          </span>
        </div>
      </div>
    </div>
  );
}
