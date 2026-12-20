import { Suspense, lazy, useMemo, useState } from 'react';
import { TIMEFRAME_IDS } from '../../utils/timeframe.js';

const PerformanceReportView = lazy(() => import('./performance-report/PerformanceReportView.jsx'));
const FundBenchmarkDuelCard = lazy(() => import('./FundBenchmarkDuelCard.jsx'));
const MonthlyPLChart = lazy(() => import('../charts/MonthlyPLChart.jsx'));
const WaterfallReturnChart = lazy(() => import('../charts/WaterfallReturnChart.jsx'));
const TradeExpectancyCard = lazy(() => import('./TradeExpectancyCard.jsx'));

const RelativeStrengthRankingCard = lazy(() => import('./RelativeStrengthRankingCard.jsx'));
const PortfolioMoneyFlowRadarCard = lazy(() => import('./PortfolioMoneyFlowRadarCard.jsx'));
const PortfolioWhatIfSimulator = lazy(() => import('./PortfolioWhatIfSimulator.jsx'));
const PortfolioStressTestCard = lazy(() => import('./PortfolioStressTestCard.jsx'));
const MacroPortfolioAlignmentCard = lazy(() => import('./MacroPortfolioAlignmentCard.jsx'));
const RealPurchasingPowerCard = lazy(() => import('./RealPurchasingPowerCard.jsx'));
const OpportunityCostCard = lazy(() => import('../OpportunityCostCard.jsx'));

const PortfolioFundamentalXRayCard = lazy(() => import('./PortfolioFundamentalXRayCard.jsx'));
const PortfolioPhilosophiesCard = lazy(() => import('./PortfolioPhilosophiesCard.jsx'));
const EarningsSeasonRadarCard = lazy(() => import('./EarningsSeasonRadarCard.jsx'));
const PortfolioChart = lazy(() => import('../charts/PortfolioChart.jsx'));
const PortfolioCorrelationRebalancer = lazy(() => import('./PortfolioCorrelationRebalancer.jsx'));
const ConfluenceAndDeepValueCard = lazy(() => import('./ConfluenceAndDeepValueCard.jsx'));

function ModuleLoadingFallback() {
  return (
    <div className="py-12 flex flex-col items-center justify-center gap-2 text-xs text-gray-400 dark:text-slate-500 animate-pulse">
      <div className="w-8 h-8 rounded-full border-2 border-indigo-200 dark:border-slate-700 border-t-indigo-600 animate-spin" />
      <span>Đang tải mô-đun phân tích...</span>
    </div>
  );
}

/**
 * Trung Tâm Phân Tích Hiệu Quả & Rủi Ro Danh Mục (9 Mô-đun tinh gọn chia 3 nhóm)
 */
export default function DashboardAnalyticsHub({
  portfolio = [],
  watchlist = [],
  buyOrders = [],
  sellOrders = [],
  dividends = [],
  marketPrices = {},
  fundamentalsMap = {},
  cashBalance = 0,
  totalCumulativePL = 0,
  timeWindow = TIMEFRAME_IDS.ALL,
  periodLabel = 'Toàn Thời Gian',
  onSelectSymbolModal,
  onNavigateBuy,
  onNavigateSell,
  onSwitchTab,
  onRefreshSuccess,
}) {
  const [activeGroup, setActiveGroup] = useState('performance'); // 'performance' | 'risk' | 'quality'
  const [activeTab, setActiveTab] = useState('factsheet');

  const groups = useMemo(() => ([
    {
      id: 'performance',
      label: 'Hiệu Suất',
      icon: '📈',
      desc: 'Báo cáo hiệu quả tổng hợp, dòng tiền lợi nhuận theo kỳ và kỷ luật giao dịch',
      tabs: [
        {
          id: 'factsheet',
          label: 'Báo Cáo Hiệu Quả (Factsheet)',
          shortLabel: 'Factsheet',
          icon: '🏛️',
          desc: 'TWR vs XIRR, tăng trưởng 100tr & Drawdown vs VN-Index/VN30, bảng nhiệt theo tháng, Up/Down Capture & Attribution',
        },
        {
          id: 'benchmark_duel',
          label: 'Đấu Trường Quỹ & ETF Việt Nam',
          shortLabel: 'Đấu Trường ETF',
          icon: '🏆',
          desc: 'So sánh trực tiếp đường tăng trưởng 100tr, Alpha, Max Drawdown & Sharpe của danh mục với ETF E1VFVN30, FUEVFVND, FUESSVFL, VN-Index & Tiết kiệm',
        },
        {
          id: 'cashflow_pl',
          label: 'Lợi Nhuận Theo Kỳ & Thác Nước',
          shortLabel: 'Theo Kỳ & Dòng Tiền',
          icon: '📊',
          desc: `Lợi nhuận thực nhận theo Tháng/Quý và dòng chảy vốn từ Vốn gốc → Lãi chốt → Cổ tức → Tạm tính ${timeWindow !== TIMEFRAME_IDS.ALL ? `(${periodLabel})` : ''}`,
        },
        {
          id: 'expectancy',
          label: 'Kỷ Luật & Expectancy',
          shortLabel: 'Expectancy',
          icon: '🎲',
          desc: 'Phân tích Win Rate, Profit Factor, Lãi/Lỗ trung bình và Kỳ vọng mỗi lệnh theo Chiến lược, Ngành và Tháng',
        },
      ],
    },
    {
      id: 'risk',
      label: 'Rủi Ro & Kịch Bản',
      icon: '🛡️',
      desc: 'Sức mạnh tương đối, dòng tiền lớn, kiểm thử chịu tải vĩ mô và sức mua thực sau lạm phát',
      tabs: [
        {
          id: 'rs_flow',
          label: 'Sức Mạnh (RS) & Dòng Tiền Lớn',
          shortLabel: 'RS & Dòng Tiền',
          icon: '⚡',
          desc: 'Xếp hạng sức mạnh giá 1M–1Y so với VN-Index kết hợp Radar dòng tiền (CMF, OBV, Wyckoff POC & VaR 95%)',
        },
        {
          id: 'stress_whatif',
          label: 'Stress Test & Kịch Bản What-If',
          shortLabel: 'Stress & What-If',
          icon: '🧪',
          desc: 'Đo sức khỏe chịu tải vĩ mô AI, mô phỏng sốc VN-Index theo Beta và đối chiếu thuận pha chu kỳ kinh tế',
        },
        {
          id: 'real_opportunity',
          label: 'Sức Mua Thực & Chi Phí Cơ Hội',
          shortLabel: 'Sức Mua Thực',
          icon: '🛡️',
          desc: 'Khấu trừ lạm phát CPI theo Fisher và so sánh chi phí cơ hội danh mục với lãi suất gửi tiết kiệm ngân hàng',
        },
      ],
    },
    {
      id: 'quality',
      label: 'Chất Lượng & Phân Bổ',
      icon: '⚖️',
      desc: 'Định giá cơ bản danh mục vs VN-Index, mùa báo cáo tài chính và tái cân bằng tỷ trọng',
      tabs: [
        {
          id: 'xray_philosophies',
          label: 'X-Ray Cơ Bản & 4 Triết Lý',
          shortLabel: 'X-Ray & Triết Lý',
          icon: '🔬',
          desc: 'P/E, P/B, ROE, Biên an toàn (MoS) gia quyền vs VN-Index và chấm điểm theo Buffett, Graham, Lynch, CANSLIM',
        },
        {
          id: 'earnings_radar',
          label: 'Radar Mùa BCTC',
          shortLabel: 'Mùa BCTC',
          icon: '📑',
          desc: 'Quét và xếp hạng KQKD quý mới nhất (Doanh thu & LNST CĐ mẹ YoY/QoQ, biên LN, CFO/LNST) của danh mục & Watchlist',
        },
        {
          id: 'allocation_rebalance',
          label: 'Phân Bổ & Tái Cân Bằng',
          shortLabel: 'Phân Bổ & Tái CB',
          icon: '⚖️',
          desc: 'Cấu trúc tỷ trọng theo Mã/Ngành GICS, ma trận tương quan 180 ngày và công cụ tái cân bằng tròn lô 100 CP',
        },
        {
          id: 'confluence_deep_value',
          label: 'Hội Tụ Cơ Bản × Kỹ Thuật & Quét Tiền Mặt',
          shortLabel: 'Hội Tụ & Tiền Mặt',
          icon: '🎯',
          desc: 'Ma trận 4 góc phần tư (Biên an toàn × Tech Score) và Bộ quét Graham Tiền mặt ròng / Vốn hóa',
        },
      ],
    },
  ]), [timeWindow, periodLabel]);

  const currentGroupObj = groups.find(g => g.id === activeGroup) || groups[0];
  const currentTabObj = currentGroupObj.tabs.find(t => t.id === activeTab) || currentGroupObj.tabs[0];

  const handleSelectGroup = (groupId) => {
    setActiveGroup(groupId);
    const targetGroup = groups.find(g => g.id === groupId);
    if (targetGroup && !targetGroup.tabs.some(t => t.id === activeTab)) {
      setActiveTab(targetGroup.tabs[0].id);
    }
  };

  const renderModule = (tabId) => {
    switch (tabId) {
      case 'factsheet':
        return (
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
        );
      case 'benchmark_duel':
        return (
          <FundBenchmarkDuelCard
            buyOrders={buyOrders}
            sellOrders={sellOrders}
            dividends={dividends}
            portfolio={portfolio}
            marketPrices={marketPrices}
            fundamentalsMap={fundamentalsMap}
            cashBalance={cashBalance}
          />
        );
      case 'cashflow_pl':
        return (
          <div className="space-y-6">
            <MonthlyPLChart
              buyOrders={buyOrders}
              sellOrders={sellOrders}
              dividends={dividends}
              onSelectSymbol={onSelectSymbolModal}
            />
            <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
              <WaterfallReturnChart
                buyOrders={buyOrders}
                sellOrders={sellOrders}
                portfolio={portfolio}
                dividends={dividends}
                marketPrices={marketPrices}
              />
            </div>
          </div>
        );
      case 'expectancy':
        return (
          <TradeExpectancyCard
            buyOrders={buyOrders}
            sellOrders={sellOrders}
            fundamentalsMap={fundamentalsMap}
          />
        );
      case 'rs_flow':
        return (
          <div className="space-y-6">
            <RelativeStrengthRankingCard
              portfolio={portfolio}
              watchlist={watchlist}
              marketPrices={marketPrices}
              fundamentalsMap={fundamentalsMap}
              onSelectSymbolModal={onSelectSymbolModal}
            />
            <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
              <PortfolioMoneyFlowRadarCard
                portfolio={portfolio}
                marketPrices={marketPrices}
                fundamentalsMap={fundamentalsMap}
                onSelectSymbolModal={onSelectSymbolModal}
              />
            </div>
          </div>
        );
      case 'stress_whatif':
        return (
          <div className="space-y-6">
            <PortfolioStressTestCard
              holdings={portfolio}
              cashBalance={cashBalance}
              onRefreshSuccess={onRefreshSuccess}
            />
            <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
              <PortfolioWhatIfSimulator
                portfolio={portfolio}
                marketPrices={marketPrices}
                fundamentalsMap={fundamentalsMap}
                cashBalance={cashBalance}
              />
            </div>
            <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
              <MacroPortfolioAlignmentCard
                portfolio={portfolio}
                marketPrices={marketPrices}
                fundamentalsMap={fundamentalsMap}
                onSelectSymbolModal={onSelectSymbolModal}
              />
            </div>
          </div>
        );
      case 'real_opportunity':
        return (
          <div className="space-y-6">
            <RealPurchasingPowerCard
              buyOrders={buyOrders}
              sellOrders={sellOrders}
              dividends={dividends}
              portfolio={portfolio}
              marketPrices={marketPrices}
            />
            <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
              <OpportunityCostCard
                buyOrders={buyOrders}
                sellOrders={sellOrders}
                dividends={dividends}
                totalCumulativePL={totalCumulativePL}
              />
            </div>
          </div>
        );
      case 'xray_philosophies':
        return (
          <div className="space-y-6">
            <PortfolioFundamentalXRayCard
              portfolio={portfolio}
              marketPrices={marketPrices}
              fundamentalsMap={fundamentalsMap}
              onSelectSymbolModal={onSelectSymbolModal}
            />
            <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
              <PortfolioPhilosophiesCard
                portfolio={portfolio}
                marketPrices={marketPrices}
                fundamentalsMap={fundamentalsMap}
                onSelectSymbolModal={onSelectSymbolModal}
              />
            </div>
          </div>
        );
      case 'earnings_radar':
        return (
          <EarningsSeasonRadarCard
            portfolio={portfolio}
            watchlist={watchlist}
            marketPrices={marketPrices}
            fundamentalsMap={fundamentalsMap}
            onSelectSymbolModal={onSelectSymbolModal}
          />
        );
      case 'allocation_rebalance':
        return (
          <div className="space-y-6">
            <PortfolioChart
              portfolio={portfolio}
              marketPrices={marketPrices}
              fundamentalsMap={fundamentalsMap}
              onSelectSymbol={onSelectSymbolModal}
            />
            <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
              <PortfolioCorrelationRebalancer
                portfolio={portfolio}
                marketPrices={marketPrices}
                cashBalance={cashBalance}
                onNavigateBuy={onNavigateBuy}
                onNavigateSell={onNavigateSell}
              />
            </div>
          </div>
        );
      case 'confluence_deep_value':
        return (
          <ConfluenceAndDeepValueCard
            portfolio={portfolio}
            watchlist={watchlist}
            onNavigateBuy={onNavigateBuy}
            onSwitchTab={onSwitchTab}
          />
        );
      default:
        return null;
    }
  };

  return (
    <div className="space-y-4">
      {/* Thanh Điều Hướng 2 Tầng Gọn Sạch (3 Nhóm × 3 Tab) */}
      <div className="card-base p-3.5 sm:p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Tầng 1: 3 Nhóm chính */}
          <div className="inline-flex items-center gap-1 bg-slate-100 dark:bg-slate-800/90 p-1 rounded-2xl text-xs self-start flex-wrap">
            {groups.map((grp) => {
              const isSelected = grp.id === activeGroup;
              return (
                <button
                  key={grp.id}
                  type="button"
                  onClick={() => handleSelectGroup(grp.id)}
                  className={`px-3.5 py-1.5 rounded-xl font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                    isSelected
                      ? 'bg-indigo-600 text-white shadow-sm shadow-indigo-600/20'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <span>{grp.icon}</span>
                  <span>{grp.label}</span>
                </button>
              );
            })}
          </div>

          {/* Tầng 2: 3 Tab con của nhóm đang chọn */}
          <div className="flex items-center gap-1.5 flex-wrap text-xs">
            {currentGroupObj.tabs.map((tab) => {
              const isActive = currentTabObj.id === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-3 py-1.5 rounded-xl font-semibold transition-all cursor-pointer flex items-center gap-1.5 border ${
                    isActive
                      ? 'bg-indigo-50 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800 shadow-2xs'
                      : 'bg-slate-50/70 dark:bg-slate-800/60 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-200/60 dark:border-slate-700/60'
                  }`}
                >
                  <span>{tab.icon}</span>
                  <span className="sm:hidden">{tab.shortLabel}</span>
                  <span className="hidden sm:inline">{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <p className="text-xs text-slate-500 dark:text-slate-400">
          {currentTabObj.desc}
        </p>
      </div>

      {/* Nội Dung Mô-đun */}
      <Suspense fallback={<ModuleLoadingFallback />}>
        <div className="min-h-[380px]">
          {renderModule(currentTabObj.id)}
        </div>
      </Suspense>
    </div>
  );
}
