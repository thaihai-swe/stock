import { useEffect, useMemo, useState } from 'react';
import { fetchDnseOhlc } from '../../../utils/api.js';
import { computePerformanceReport } from '../../../utils/analytics/performanceReportEngine.js';
import { fmtDate, plColor } from '../../../utils/format.js';
import PerformanceNavChart from './PerformanceNavChart.jsx';
import PerformanceScorecardSection from './PerformanceScorecardSection.jsx';
import PerformanceMonthlyHeatmap from './PerformanceMonthlyHeatmap.jsx';
import PerformanceAttributionSection from './PerformanceAttributionSection.jsx';
import PerformanceCommentaryCard from './PerformanceCommentaryCard.jsx';

const PERIOD_OPTIONS = [
  { id: 'YTD', label: 'YTD' },
  { id: '1Y', label: '1 Năm' },
  { id: 'ALL', label: 'Toàn thời gian' },
];

export default function PerformanceReportView({
  buyOrders = [],
  sellOrders = [],
  dividends = [],
  portfolio = [],
  marketPrices = {},
  fundamentalsMap = {},
  cashBalance = 0,
  onSelectSymbolModal,
}) {
  const [period, setPeriod] = useState('ALL'); // 'YTD' | '1Y' | 'ALL'
  const [activeBenchmark, setActiveBenchmark] = useState('VNINDEX'); // 'VNINDEX' | 'VN30'
  const [vnindexCandles, setVnindexCandles] = useState(null);
  const [vn30Candles, setVn30Candles] = useState(null);
  const [symbolCandlesMap, setSymbolCandlesMap] = useState({});
  const [loading, setLoading] = useState(false);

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

  // Tải nến ngày các mã nắm giữ lớn nhất để tái tạo đường NAV thực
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
    ).then(results => {
      if (!isMounted) return;
      const nextMap = {};
      results.forEach(r => {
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

  const report = useMemo(() => {
    return computePerformanceReport({
      buyOrders,
      sellOrders,
      dividends,
      portfolio,
      marketPrices,
      fundamentalsMap,
      cashBalance,
      vnindexData: vnindexCandles,
      vn30Data: vn30Candles,
      symbolCandlesMap,
      period,
      activeBenchmark,
    });
  }, [
    buyOrders,
    sellOrders,
    dividends,
    portfolio,
    marketPrices,
    fundamentalsMap,
    cashBalance,
    vnindexCandles,
    vn30Candles,
    symbolCandlesMap,
    period,
    activeBenchmark,
  ]);

  const { meta, kpis, navSeries, trailing, heatmap, attribution, snapshot, commentary } = report;

  // Đánh giá ngắn gọn cho Sharpe
  const sharpeRating = kpis.sharpe >= 1.5
    ? 'Xuất sắc'
    : kpis.sharpe >= 1.0
      ? 'Rất tốt'
      : kpis.sharpe >= 0.5
        ? 'Khá tốt'
        : 'Cần tối ưu';

  const xirrDiff = kpis.xirrPct != null ? parseFloat((kpis.xirrPct - kpis.cagrPct).toFixed(1)) : null;

  return (
    <div className="space-y-5">
      {/* 1. HEADER BÁO CÁO & DẢI 5 CHỈ SỐ QUYẾT ĐỊNH */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 overflow-hidden shadow-2xs">
        <div className="p-4 sm:p-6 border-b border-slate-100 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-md text-[11px] font-bold tracking-wide bg-indigo-600 text-white">
                FACTSHEET HIỆU QUẢ
              </span>
              <span className="text-xs text-slate-400 dark:text-slate-500">
                Chốt dữ liệu: {fmtDate(meta.endDate)} · Chuẩn đo lường TWR &amp; XIRR
              </span>
            </div>
            <h2 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
              Báo Cáo Hiệu Quả Danh Mục Đầu Tư
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Đánh giá tăng trưởng tài sản ròng, chất lượng quản trị rủi ro và phân rã nguồn gốc lợi nhuận so với thị trường chung.
            </p>
          </div>

          {/* Bộ lọc kỳ & benchmark */}
          <div className="flex flex-wrap items-center gap-2 text-xs shrink-0">
            <div className="inline-flex rounded-xl p-1 bg-slate-100 dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700">
              {PERIOD_OPTIONS.map(opt => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setPeriod(opt.id)}
                  className={`px-3 py-1.5 rounded-lg font-semibold transition-all cursor-pointer ${
                    period === opt.id
                      ? 'bg-indigo-600 text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="inline-flex rounded-xl p-1 bg-slate-100 dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700">
              <button
                type="button"
                onClick={() => setActiveBenchmark('VNINDEX')}
                className={`px-3 py-1.5 rounded-lg font-semibold transition-all cursor-pointer ${
                  activeBenchmark === 'VNINDEX'
                    ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-300 shadow-xs'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                vs VN-Index
              </button>
              <button
                type="button"
                onClick={() => setActiveBenchmark('VN30')}
                className={`px-3 py-1.5 rounded-lg font-semibold transition-all cursor-pointer ${
                  activeBenchmark === 'VN30'
                    ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-300 shadow-xs'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                vs VN30
              </button>
            </div>
          </div>
        </div>

        {/* 2. DẢI 5 CHỈ SỐ QUYẾT ĐỊNH */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-slate-100 dark:divide-slate-800">
          <div className="p-4 sm:p-5">
            <div className="text-xs text-slate-500 dark:text-slate-400 font-medium">Lợi nhuận theo thời gian (TWR)</div>
            <div className={`text-xl sm:text-2xl font-bold tabular-nums mt-1 ${plColor(kpis.twrPct)}`}>
              {kpis.twrPct > 0 ? '+' : ''}{kpis.twrPct}%
            </div>
            <div className="text-[11px] text-slate-400 dark:text-slate-500 mt-1 tabular-nums">
              100tr → {kpis.growthOf100}tr · CAGR {kpis.cagrPct > 0 ? '+' : ''}{kpis.cagrPct}%
            </div>
          </div>

          <div className="p-4 sm:p-5">
            <div className="text-xs text-slate-500 dark:text-slate-400 font-medium">Lợi suất dòng tiền (XIRR)</div>
            <div className={`text-xl sm:text-2xl font-bold tabular-nums mt-1 ${kpis.xirrPct != null ? plColor(kpis.xirrPct) : 'text-slate-400'}`}>
              {kpis.xirrPct != null ? `${kpis.xirrPct > 0 ? '+' : ''}${kpis.xirrPct}%` : '—'}
            </div>
            <div className={`text-[11px] mt-1 tabular-nums ${xirrDiff != null && xirrDiff >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400 dark:text-slate-500'}`}>
              {xirrDiff != null
                ? (xirrDiff >= 0
                    ? `▲ Giải ngân hiệu quả (+${xirrDiff}%)`
                    : `▼ Chênh lệch dòng tiền (${xirrDiff}%)`)
                : 'Cần tối thiểu 7 ngày giao dịch'}
            </div>
          </div>

          <div className="p-4 sm:p-5">
            <div className="text-xs text-slate-500 dark:text-slate-400 font-medium">Vượt trội thị trường (Alpha)</div>
            <div className={`text-xl sm:text-2xl font-bold tabular-nums mt-1 ${plColor(kpis.alphaPct)}`}>
              {kpis.alphaPct > 0 ? '+' : ''}{kpis.alphaPct}%
            </div>
            <div className="text-[11px] text-slate-400 dark:text-slate-500 mt-1 tabular-nums">
              DM {kpis.twrPct > 0 ? '+' : ''}{kpis.twrPct}% vs {meta.benchLabel} {kpis.benchPct > 0 ? '+' : ''}{kpis.benchPct}%
            </div>
          </div>

          <div className="p-4 sm:p-5">
            <div className="text-xs text-slate-500 dark:text-slate-400 font-medium">Sharpe / Calmar Ratio</div>
            <div className="text-xl sm:text-2xl font-bold tabular-nums mt-1 text-slate-900 dark:text-slate-100">
              {kpis.sharpe}{' '}
              <span className="text-sm sm:text-base font-normal text-slate-400">/ {kpis.calmar}</span>
            </div>
            <div className="text-[11px] text-slate-400 dark:text-slate-500 mt-1">
              Chất lượng sinh lời: <b className="text-slate-600 dark:text-slate-300">{sharpeRating}</b>
            </div>
          </div>

          <div className="p-4 sm:p-5 col-span-2 sm:col-span-1">
            <div className="text-xs text-slate-500 dark:text-slate-400 font-medium">Sụt giảm tối đa (Max DD)</div>
            <div className="text-xl sm:text-2xl font-bold tabular-nums mt-1 text-rose-600 dark:text-rose-400">
              {kpis.maxDD}%
            </div>
            <div className="text-[11px] text-slate-400 dark:text-slate-500 mt-1 tabular-nums">
              {meta.benchLabel}: {kpis.benchMaxDD}%
              {kpis.recoveryDays != null
                ? ` · Hồi phục: ${kpis.recoveryDays} ngày`
                : (kpis.maxDD < 0 ? ' · Đang hồi phục' : '')}
            </div>
          </div>
        </div>
      </section>

      {/* 3. BIỂU ĐỒ TĂNG TRƯỞNG 100 TRIỆU & UNDERWATER DRAWDOWN */}
      <PerformanceNavChart
        navSeries={navSeries}
        benchLabel={meta.benchLabel}
        loading={loading}
      />

      {/* 4. BẢNG HIỆU SUẤT ĐA KỲ & THẺ BẮT NHỊP / RỦI RO */}
      <PerformanceScorecardSection
        trailing={trailing}
        kpis={kpis}
        heatmap={heatmap}
        benchLabel={meta.benchLabel}
        activeBenchmark={meta.activeBenchmark}
        hasVn30={meta.hasVn30}
      />

      {/* 5. BẢNG NHIỆT LỢI NHUẬN THEO THÁNG & NĂM */}
      <PerformanceMonthlyHeatmap
        heatmap={heatmap}
        benchLabel={meta.benchLabel}
      />

      {/* 6. PHÂN RÃ ĐÓNG GÓP HIỆU SUẤT & ĐẶC TÍNH ĐỊNH GIÁ DANH MỤC */}
      <PerformanceAttributionSection
        attribution={attribution}
        snapshot={snapshot}
        onSelectSymbolModal={onSelectSymbolModal}
      />

      {/* 7. TỔNG KẾT ĐÁNH GIÁ & GHI CHÚ KỲ BÁO CÁO */}
      <PerformanceCommentaryCard commentary={commentary} report={report} />
    </div>
  );
}
