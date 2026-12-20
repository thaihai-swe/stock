import { useEffect, useMemo, useState } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { fetchDnseOhlc, fetchValuationMacro } from '../../utils/api.js';
import { computePerformanceReport } from '../../utils/analytics/performanceReportEngine.js';
import {
  VN_FUND_BENCHMARKS,
  buildFundBenchmarkDuel,
} from '../../utils/fundBenchmarkDuelEngine.js';
import { fmtDate, fmtMoney } from '../../utils/format.js';

const PERIOD_OPTIONS = [
  { id: '6M', label: '6 Tháng' },
  { id: 'YTD', label: 'YTD' },
  { id: '1Y', label: '1 Năm' },
  { id: 'ALL', label: 'Toàn thời gian' },
];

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

function getStartDateForPeriod(period) {
  const now = new Date();
  if (period === '6M') {
    const d = new Date(now);
    d.setMonth(d.getMonth() - 6);
    return d.toISOString().slice(0, 10);
  }
  if (period === 'YTD') {
    return `${now.getFullYear()}-01-01`;
  }
  if (period === '1Y') {
    const d = new Date(now);
    d.setFullYear(d.getFullYear() - 1);
    return d.toISOString().slice(0, 10);
  }
  return '';
}

function CustomDuelTooltip({ active, payload, label, lookup }) {
  if (!active || !payload || payload.length === 0) return null;
  const sorted = [...payload].sort((a, b) => (Number(b.value) || 0) - (Number(a.value) || 0));

  return (
    <div className="bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm border border-gray-200 dark:border-slate-700 rounded-2xl p-3 shadow-lg text-xs space-y-1.5 min-w-[220px]">
      <div className="font-extrabold text-gray-800 dark:text-slate-100 border-b border-gray-100 dark:border-slate-800 pb-1">
        📅 {fmtDate(label)}
      </div>
      {sorted.map(entry => {
        const meta = lookup[entry.dataKey] || {};
        const val = Number(entry.value || 100_000_000);
        const pct = ((val - 100_000_000) / 100_000_000) * 100;
        return (
          <div key={entry.dataKey} className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: entry.color }} />
              <span className={`truncate ${meta.isPortfolio ? 'font-extrabold text-indigo-700 dark:text-indigo-300' : 'font-semibold text-gray-700 dark:text-slate-300'}`}>
                {meta.shortName || entry.dataKey}
              </span>
            </div>
            <div className="text-right whitespace-nowrap">
              <span className="font-bold text-gray-900 dark:text-white">{(val / 1_000_000).toFixed(1)}tr</span>
              <span className={`ml-1.5 text-[10px] font-bold ${pct >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'}`}>
                ({pct >= 0 ? '+' : ''}{pct.toFixed(1)}%)
              </span>
            </div>
          </div>
        );
      })}
    </div>
  );
}

export default function FundBenchmarkDuelCard({
  buyOrders = [],
  sellOrders = [],
  dividends = [],
  portfolio = [],
  marketPrices = {},
  fundamentalsMap = {},
  cashBalance = 0,
}) {
  const [period, setPeriod] = useState('1Y');
  const [benchmarkCandlesMap, setBenchmarkCandlesMap] = useState({});
  const [symbolCandlesMap, setSymbolCandlesMap] = useState({});
  const [savingsRatePct, setSavingsRatePct] = useState(5.5);
  const [loading, setLoading] = useState(true);
  const [hiddenLines, setHiddenLines] = useState({});

  // 1. Tải song song nến 1D của các Quỹ ETF Việt Nam & VN-Index từ DNSE
  useEffect(() => {
    let active = true;
    setLoading(true);
    const nowSec = Math.floor(Date.now() / 1000);
    const fromSec = nowSec - (3 * 365 * 86400);

    const dnseTargets = VN_FUND_BENCHMARKS.filter(b => b.source !== 'fixed_rate');

    Promise.allSettled([
      ...dnseTargets.map(bm =>
        fetchDnseOhlc({
          symbol: bm.symbol,
          resolution: '1D',
          from: String(fromSec),
          to: String(nowSec),
        }).then(res => ({
          id: bm.id,
          data: res?.data?.t?.length ? res.data : (res?.t?.length ? res : null),
        }))
      ),
      fetchValuationMacro().catch(() => null),
    ]).then(results => {
      if (!active) return;
      const nextMap = {};
      results.slice(0, dnseTargets.length).forEach(r => {
        if (r.status === 'fulfilled' && r.value?.data) {
          nextMap[r.value.id] = r.value.data;
        }
      });
      setBenchmarkCandlesMap(nextMap);

      const macroRes = results[dnseTargets.length];
      if (macroRes?.status === 'fulfilled' && macroRes.value?.macro?.savingsRate12m) {
        setSavingsRatePct(Number(macroRes.value.macro.savingsRate12m) || 5.5);
      }
    }).finally(() => {
      if (active) setLoading(false);
    });

    return () => { active = false; };
  }, []);

  // 2. Tải nến 1D cho các mã nắm giữ lớn nhất để tái tạo đường NAV thực
  const holdingSymbolsKey = useMemo(() => {
    return (portfolio || [])
      .filter(p => p && p.symbol && p.totalQty > 0)
      .sort((a, b) => (b.totalCost || 0) - (a.totalCost || 0))
      .slice(0, 8)
      .map(p => p.symbol.toUpperCase())
      .join(',');
  }, [portfolio]);

  useEffect(() => {
    if (!holdingSymbolsKey) return;
    let active = true;
    const symbols = holdingSymbolsKey.split(',').filter(Boolean);
    const nowSec = Math.floor(Date.now() / 1000);
    const fromSec = nowSec - (3 * 365 * 86400);

    Promise.allSettled(
      symbols.map(sym =>
        fetchDnseOhlc({
          symbol: sym,
          resolution: '1D',
          from: String(fromSec),
          to: String(nowSec),
        }).then(res => ({
          sym,
          data: res?.data?.t?.length ? res.data : (res?.t?.length ? res : null),
        }))
      )
    ).then(results => {
      if (!active) return;
      const next = {};
      results.forEach(r => {
        if (r.status === 'fulfilled' && r.value?.data) {
          next[r.value.sym] = r.value.data;
        }
      });
      if (Object.keys(next).length > 0) {
        setSymbolCandlesMap(next);
      }
    });

    return () => { active = false; };
  }, [holdingSymbolsKey]);

  // 3. Tính đường NAV thực tế của danh mục qua engine sẵn có
  const perfReport = useMemo(() => {
    const reportPeriod = period === '6M' ? '1Y' : period;
    return computePerformanceReport({
      buyOrders,
      sellOrders,
      dividends,
      portfolio,
      marketPrices,
      fundamentalsMap,
      cashBalance,
      vnindexData: benchmarkCandlesMap.VNINDEX || null,
      vn30Data: benchmarkCandlesMap.E1VFVN30 || null,
      symbolCandlesMap,
      period: reportPeriod,
      activeBenchmark: 'VNINDEX',
    });
  }, [
    buyOrders,
    sellOrders,
    dividends,
    portfolio,
    marketPrices,
    fundamentalsMap,
    cashBalance,
    benchmarkCandlesMap,
    symbolCandlesMap,
    period,
  ]);

  // 4. Xây dựng Đấu Trường So Sánh Quỹ & ETF
  const duel = useMemo(() => {
    const startDate = getStartDateForPeriod(period);
    return buildFundBenchmarkDuel({
      portfolioSeries: perfReport?.navSeries || [],
      portfolioKpis: perfReport?.kpis || {},
      benchmarkCandlesMap,
      savingsRatePct,
      startDate,
    });
  }, [perfReport, benchmarkCandlesMap, savingsRatePct, period]);

  const entityLookup = useMemo(() => {
    const map = {};
    duel.leaderboard.forEach(item => {
      map[item.id] = item;
    });
    return map;
  }, [duel.leaderboard]);

  const toggleLine = (id) => {
    if (id === 'PORTFOLIO') return;
    setHiddenLines(prev => ({ ...prev, [id]: !prev[id] }));
  };

  const verdictStyle = VERDICT_STYLES[duel.verdict.color] || VERDICT_STYLES.blue;

  return (
    <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 sm:p-6 border border-gray-100 dark:border-slate-800 shadow-sm space-y-6 transition-colors">
      {/* 1. HEADER & BỘ LỌC KHUNG THỜI GIAN */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-gray-100 dark:border-slate-800">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[11px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300 border border-indigo-200/80 dark:border-indigo-800">
              Fund Benchmark Duel
            </span>
            {duel.periodRange.startDate && duel.periodRange.endDate && (
              <span className="text-[11px] font-semibold text-gray-400 dark:text-slate-500">
                {fmtDate(duel.periodRange.startDate)} → {fmtDate(duel.periodRange.endDate)}
              </span>
            )}
          </div>
          <h3 className="text-base sm:text-lg font-black text-gray-900 dark:text-white mt-1 flex items-center gap-2">
            <span>🏆</span> Đấu Trường So Sánh Với Quỹ Mở & ETF Việt Nam
          </h3>
          <p className="text-xs text-gray-500 dark:text-slate-400 mt-0.5">
            Đối chiếu trực tiếp hiệu suất & rủi ro danh mục tự đầu tư với E1VFVN30, FUEVFVND (Diamond), FUESSVFL, VN-Index & Tiết kiệm
          </p>
        </div>

        <div className="inline-flex p-1 rounded-2xl bg-gray-100 dark:bg-slate-800 border border-gray-200/80 dark:border-slate-700 self-start sm:self-auto shrink-0">
          {PERIOD_OPTIONS.map(opt => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setPeriod(opt.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-extrabold transition-all cursor-pointer ${
                period === opt.id
                  ? 'bg-indigo-600 text-white shadow-2xs'
                  : 'text-gray-600 dark:text-slate-300 hover:text-gray-900 dark:hover:text-white'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* 2. BANNER KẾT LUẬN ĐẤU TRƯỜNG */}
      <div className={`p-4 rounded-2xl border space-y-1.5 ${verdictStyle.box}`}>
        <div className="flex items-center gap-2 flex-wrap">
          <span className={`text-xs font-extrabold px-3 py-0.5 rounded-full ${verdictStyle.badge}`}>
            {duel.verdict.badge}
          </span>
          <h4 className={`text-sm sm:text-base font-extrabold ${verdictStyle.title}`}>
            {duel.verdict.title}
          </h4>
        </div>
        <p className="text-xs text-gray-700 dark:text-slate-300 leading-relaxed">
          {duel.verdict.summary}
        </p>
      </div>

      {/* 3. BIỂU ĐỒ TĂNG TRƯỞNG 100 TRIỆU VNĐ (GROWTH OF 100M VND) */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <h4 className="text-xs font-extrabold uppercase tracking-wider text-gray-700 dark:text-slate-300">
            📈 Mô Phỏng Tăng Trưởng 100 Triệu VNĐ (Bấm để bật/tắt đường quỹ)
          </h4>
          <div className="flex items-center flex-wrap gap-1.5">
            {duel.leaderboard.map(item => {
              const isHidden = Boolean(hiddenLines[item.id]);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => toggleLine(item.id)}
                  className={`inline-flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-1 rounded-xl border transition-all ${
                    item.isPortfolio
                      ? 'bg-indigo-50 dark:bg-indigo-950/60 border-indigo-300 dark:border-indigo-700 text-indigo-800 dark:text-indigo-200 cursor-default'
                      : isHidden
                        ? 'bg-gray-50 dark:bg-slate-800/40 border-gray-200 dark:border-slate-700 text-gray-400 line-through cursor-pointer opacity-60'
                        : 'bg-white dark:bg-slate-800 border-gray-200 dark:border-slate-700 text-gray-700 dark:text-slate-200 hover:bg-gray-50 cursor-pointer'
                  }`}
                >
                  <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: item.color }} />
                  <span>{item.shortName}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="h-[300px] sm:h-[340px] w-full bg-gray-50/60 dark:bg-slate-800/30 rounded-2xl p-3 border border-gray-100 dark:border-slate-800">
          {loading && duel.chartData.length < 2 ? (
            <div className="h-full flex items-center justify-center text-xs text-gray-400 animate-pulse">
              Đang nạp dữ liệu lịch sử các quỹ ETF từ DNSE...
            </div>
          ) : duel.chartData.length < 2 ? (
            <div className="h-full flex items-center justify-center text-xs text-gray-400">
              Chưa đủ dữ liệu lịch sử cho khung thời gian này.
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={duel.chartData} margin={{ top: 10, right: 16, left: 4, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
                <XAxis
                  dataKey="date"
                  tick={{ fontSize: 11 }}
                  tickFormatter={v => String(v).slice(2, 7)}
                  minTickGap={28}
                />
                <YAxis
                  tick={{ fontSize: 11 }}
                  tickFormatter={v => `${Math.round(v / 1_000_000)}tr`}
                  domain={['auto', 'auto']}
                  width={48}
                />
                <Tooltip content={<CustomDuelTooltip lookup={entityLookup} />} />
                {duel.leaderboard.map(item => {
                  if (hiddenLines[item.id]) return null;
                  return (
                    <Line
                      key={item.id}
                      type="monotone"
                      dataKey={item.id}
                      stroke={item.color}
                      strokeWidth={item.isPortfolio ? 3 : 2}
                      strokeDasharray={item.id === 'SAVINGS' ? '5 4' : undefined}
                      dot={false}
                      activeDot={{ r: item.isPortfolio ? 5 : 4 }}
                      connectNulls
                    />
                  );
                })}
              </LineChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      {/* 4. BẢNG XẾP HẠNG ĐẤU TRƯỜNG (LEADERBOARD) */}
      <div className="space-y-2.5">
        <h4 className="text-xs font-extrabold uppercase tracking-wider text-gray-700 dark:text-slate-300">
          🏅 Bảng Xếp Hạng Hiệu Suất & Rủi Ro ({PERIOD_OPTIONS.find(p => p.id === period)?.label})
        </h4>
        <div className="overflow-x-auto rounded-2xl border border-gray-100 dark:border-slate-800">
          <table className="w-full text-xs sm:text-sm">
            <thead className="bg-gray-50 dark:bg-slate-800/80 text-gray-500 dark:text-slate-400 text-[11px] uppercase tracking-wider border-b border-gray-100 dark:border-slate-800">
              <tr>
                <th className="text-center px-3 py-3 w-12">Hạng</th>
                <th className="text-left px-4 py-3">Danh Mục / Quỹ ETF</th>
                <th className="text-right px-4 py-3">Lợi Nhuận</th>
                <th className="text-right px-4 py-3">Alpha Của Bạn</th>
                <th className="text-right px-4 py-3">100tr Thành</th>
                <th className="text-right px-4 py-3">Max Drawdown</th>
                <th className="text-right px-4 py-3">Biến Động (Vol)</th>
                <th className="text-right px-4 py-3">Sharpe</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-slate-800">
              {duel.leaderboard.map(item => (
                <tr
                  key={item.id}
                  className={
                    item.isPortfolio
                      ? 'bg-indigo-50/70 dark:bg-indigo-950/35 font-bold'
                      : 'hover:bg-gray-50/80 dark:hover:bg-slate-800/40'
                  }
                >
                  <td className="px-3 py-3 text-center font-extrabold">
                    {item.rank === 1 ? '🥇' : item.rank === 2 ? '🥈' : item.rank === 3 ? '🥉' : `#${item.rank}`}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: item.color }} />
                      <div>
                        <div className={`font-extrabold ${item.isPortfolio ? 'text-indigo-700 dark:text-indigo-300' : 'text-gray-900 dark:text-slate-100'}`}>
                          {item.name}
                          {!item.isPortfolio && item.source === 'dnse_stock' && (
                            <span className="ml-1.5 text-[10px] font-bold px-1.5 py-0.5 rounded bg-gray-100 dark:bg-slate-800 text-gray-500 dark:text-slate-400">
                              {item.symbol}
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-gray-400 dark:text-slate-500">
                          {item.category}
                          {item.expenseRatioPct > 0 ? ` · Phí QL ~${item.expenseRatioPct}%/năm` : ''}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className={`px-4 py-3 text-right font-extrabold ${item.totalReturnPct >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'}`}>
                    {item.totalReturnPct >= 0 ? '+' : ''}{item.totalReturnPct}%
                  </td>
                  <td className="px-4 py-3 text-right">
                    {item.isPortfolio ? (
                      <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-700 dark:bg-indigo-900/60 dark:text-indigo-300">
                        Chuẩn So Sánh
                      </span>
                    ) : (
                      <span className={`font-extrabold ${item.alphaVsPortfolio >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'}`}>
                        {item.alphaVsPortfolio >= 0 ? `+${item.alphaVsPortfolio}%` : `${item.alphaVsPortfolio}%`}
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right font-bold text-gray-800 dark:text-slate-200 whitespace-nowrap">
                    {fmtMoney(item.value100m)}đ
                  </td>
                  <td className="px-4 py-3 text-right font-semibold text-rose-500">
                    {item.maxDrawdownPct ? `${item.maxDrawdownPct}%` : '0%'}
                  </td>
                  <td className="px-4 py-3 text-right text-gray-600 dark:text-slate-300">
                    {item.volatilityPct ? `${item.volatilityPct}%` : '0%'}
                  </td>
                  <td className="px-4 py-3 text-right font-bold text-gray-800 dark:text-slate-200">
                    {item.sharpeRatio ? item.sharpeRatio.toFixed(2) : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
