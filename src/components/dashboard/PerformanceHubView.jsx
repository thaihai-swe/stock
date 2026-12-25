import { Suspense, lazy, useMemo, useState } from 'react';
import { Activity, BarChart3, Dices, FileBarChart2, Landmark, Trophy } from 'lucide-react';
import { TabSkeleton } from '../common/SkeletonLoader.jsx';
import { TimeFilterBar, useTimeRangeFilter, filterByDateRange } from '../../shared/ui/index.js';

const PerformanceReportView = lazy(() => import('./performance-report/PerformanceReportView.jsx'));
const BenchmarkComparisonV2Chart = lazy(() => import('../charts/BenchmarkComparisonV2Chart.jsx'));
const FundBenchmarkDuelCard = lazy(() => import('./FundBenchmarkDuelCard.jsx'));
const MonthlyPLChart = lazy(() => import('../charts/MonthlyPLChart.jsx'));
const WaterfallReturnChart = lazy(() => import('../charts/WaterfallReturnChart.jsx'));
const TradeExpectancyCard = lazy(() => import('./TradeExpectancyCard.jsx'));
const EarningsSeasonRadarV2Card = lazy(() => import('./EarningsSeasonRadarV2Card.jsx'));

const PERF_TABS = [
  {
    id: 'factsheet',
    label: 'Báo Cáo Hiệu Quả (Factsheet)',
    shortLabel: 'Factsheet',
    icon: Landmark,
    desc: 'TWR vs XIRR, tăng trưởng 100tr & Drawdown vs VN-Index/VN30, bảng nhiệt theo tháng, Up/Down Capture & Attribution',
  },
  {
    id: 'nav_vs_vni',
    label: 'Biểu Đồ Đường NAV vs VN-Index / VN30',
    shortLabel: 'NAV vs VN-Index',
    icon: Activity,
    desc: 'Đường cong tăng trưởng % tích lũy của Danh mục so với VN-Index & VN30, kèm Alpha, Beta, Tương quan & Max Drawdown',
  },
  {
    id: 'benchmark_duel',
    label: 'Đấu Trường Quỹ & ETF',
    shortLabel: 'Đấu Trường ETF',
    icon: Trophy,
    desc: 'So sánh đường tăng trưởng 100tr, Alpha, Max Drawdown & Sharpe với ETF E1VFVN30, FUEVFVND, VN-Index & Tiết kiệm',
  },
  {
    id: 'cashflow_pl',
    label: 'Lợi Nhuận Theo Kỳ & Thác Nước',
    shortLabel: 'Theo Kỳ & Thác Nước',
    icon: BarChart3,
    desc: 'Lợi nhuận thực nhận theo Tháng/Quý và dòng chảy vốn từ Vốn gốc → Lãi chốt → Cổ tức → Tạm tính',
  },
  {
    id: 'expectancy',
    label: 'Kỷ Luật & Expectancy',
    shortLabel: 'Kỷ Luật & Expectancy',
    icon: Dices,
    desc: 'Win Rate, Profit Factor, Payoff Ratio và Kỳ vọng mỗi lệnh theo Chiến lược, Ngành và Tháng',
  },
  {
    id: 'earnings_radar',
    label: 'Radar Mùa BCTC',
    shortLabel: 'Radar Mùa BCTC',
    icon: FileBarChart2,
    desc: 'Quét nhanh Doanh thu YoY, LNST YoY, Biên ròng và CFO/LNST quý mới nhất cho toàn bộ Danh mục & Watchlist',
  },
];

export default function PerformanceHubView({
  buyOrders = [],
  sellOrders = [],
  dividends = [],
  portfolio = [],
  watchlist = [],
  marketPrices = {},
  fundamentalsMap = {},
  cashBalance = 0,
  onSelectSymbolModal,
  onOpenResearch,
}) {
  const [activeTab, setActiveTab] = useState('factsheet');
  const tf = useTimeRangeFilter();
  const currentMeta = PERF_TABS.find(t => t.id === activeTab) || PERF_TABS[0];

  const periodBuys = useMemo(() => filterByDateRange(buyOrders, tf.startDate, tf.endDate), [buyOrders, tf.startDate, tf.endDate]);
  const periodSells = useMemo(() => filterByDateRange(sellOrders, tf.startDate, tf.endDate), [sellOrders, tf.startDate, tf.endDate]);
  const periodDivs = useMemo(() => filterByDateRange(dividends, tf.startDate, tf.endDate), [dividends, tf.startDate, tf.endDate]);

  const showSharedTimeFilter = activeTab === 'cashflow_pl' || activeTab === 'expectancy';

  return (
    <div className="space-y-4">
      {/* Thanh chọn 4 mô-đun Báo Cáo Hiệu Quả giống V1 */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-3 sm:p-4 space-y-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {PERF_TABS.map(tab => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  active
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{tab.shortLabel}</span>
              </button>
            );
          })}
        </div>
        <p className="text-[11px] text-slate-500 dark:text-slate-400">
          <b className="text-slate-700 dark:text-slate-200">{currentMeta.label}:</b> {currentMeta.desc}
        </p>

        {showSharedTimeFilter && (
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
            <TimeFilterBar
              preset={tf.preset}
              startDate={tf.startDate}
              endDate={tf.endDate}
              onSelectPreset={tf.selectPreset}
              onChangeDates={tf.updateCustomDates}
              onReset={tf.reset}
              compact
            />
          </div>
        )}
      </div>

      {/* Nội dung từng mô-đun */}
      <Suspense fallback={<TabSkeleton />}>
        {activeTab === 'factsheet' && (
          <PerformanceReportView
            buyOrders={buyOrders}
            sellOrders={sellOrders}
            dividends={dividends}
            portfolio={portfolio}
            marketPrices={marketPrices}
            fundamentalsMap={fundamentalsMap}
            cashBalance={cashBalance}
            onSelectSymbolModal={onSelectSymbolModal}
          />
        )}

        {activeTab === 'nav_vs_vni' && (
          <BenchmarkComparisonV2Chart
            buyOrders={buyOrders}
            sellOrders={sellOrders}
            dividends={dividends}
            portfolio={portfolio}
            marketPrices={marketPrices}
            fundamentalsMap={fundamentalsMap}
          />
        )}

        {activeTab === 'benchmark_duel' && (
          <FundBenchmarkDuelCard
            buyOrders={buyOrders}
            sellOrders={sellOrders}
            dividends={dividends}
            portfolio={portfolio}
            marketPrices={marketPrices}
            fundamentalsMap={fundamentalsMap}
            cashBalance={cashBalance}
          />
        )}

        {activeTab === 'cashflow_pl' && (
          <div className="space-y-6">
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-4 sm:p-5">
              <MonthlyPLChart
                buyOrders={periodBuys}
                sellOrders={periodSells}
                dividends={periodDivs}
                onSelectSymbol={onSelectSymbolModal}
              />
            </div>
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-4 sm:p-5">
              <WaterfallReturnChart
                buyOrders={periodBuys}
                sellOrders={periodSells}
                portfolio={portfolio}
                dividends={periodDivs}
                marketPrices={marketPrices}
              />
            </div>
          </div>
        )}

        {activeTab === 'expectancy' && (
          <TradeExpectancyCard
            buyOrders={periodBuys}
            sellOrders={periodSells}
            fundamentalsMap={fundamentalsMap}
          />
        )}

        {activeTab === 'earnings_radar' && (
          <EarningsSeasonRadarV2Card
            portfolio={portfolio}
            watchlist={watchlist}
            onOpenResearch={onOpenResearch}
          />
        )}
      </Suspense>
    </div>
  );
}
