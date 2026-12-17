import { Suspense, lazy, useMemo, useState } from 'react';
import { TIMEFRAME_IDS } from '../../utils/timeframe.js';

const PerformanceReportView = lazy(() => import('./performance-report/PerformanceReportView.jsx'));
const MonthlyPLChart = lazy(() => import('../charts/MonthlyPLChart.jsx'));
const PortfolioChart = lazy(() => import('../charts/PortfolioChart.jsx'));
const StockContributionChart = lazy(() => import('../charts/StockContributionChart.jsx'));
const WaterfallReturnChart = lazy(() => import('../charts/WaterfallReturnChart.jsx'));
const BenchmarkComparisonChart = lazy(() => import('../charts/BenchmarkComparisonChart.jsx'));
const RealPurchasingPowerCard = lazy(() => import('./RealPurchasingPowerCard.jsx'));
const PortfolioCorrelationRebalancer = lazy(() => import('./PortfolioCorrelationRebalancer.jsx'));
const PortfolioWhatIfSimulator = lazy(() => import('./PortfolioWhatIfSimulator.jsx'));
const PortfolioFundamentalXRayCard = lazy(() => import('./PortfolioFundamentalXRayCard.jsx'));
const RelativeStrengthRankingCard = lazy(() => import('./RelativeStrengthRankingCard.jsx'));
const PortfolioMoneyFlowRadarCard = lazy(() => import('./PortfolioMoneyFlowRadarCard.jsx'));
const PortfolioPhilosophiesCard = lazy(() => import('./PortfolioPhilosophiesCard.jsx'));
const TradeExpectancyCard = lazy(() => import('./TradeExpectancyCard.jsx'));
const MacroPortfolioAlignmentCard = lazy(() => import('./MacroPortfolioAlignmentCard.jsx'));
const EarningsSeasonRadarCard = lazy(() => import('./EarningsSeasonRadarCard.jsx'));

function ModuleLoadingFallback() {
  return (
    <div className="py-12 flex flex-col items-center justify-center gap-2 text-xs text-gray-400 dark:text-slate-500 animate-pulse">
      <div className="w-8 h-8 rounded-full border-2 border-indigo-200 dark:border-slate-700 border-t-indigo-600 animate-spin" />
      <span>Đang tải mô-đun phân tích...</span>
    </div>
  );
}

export default function DashboardAnalyticsHub({
  portfolio = [],
  watchlist = [],
  buyOrders = [],
  sellOrders = [],
  dividends = [],
  marketPrices = {},
  fundamentalsMap = {},
  cashBalance = 0,
  timeWindow = TIMEFRAME_IDS.ALL,
  periodLabel = 'Toàn Thời Gian',
  onSelectSymbolModal,
  onNavigateBuy,
  onNavigateSell,
}) {
  const [activeGroup, setActiveGroup] = useState('performance'); // 'performance' | 'risk' | 'allocation'
  const [activeTab, setActiveTab] = useState('factsheet');
  const [viewMode, setViewMode] = useState('tabs'); // 'tabs' | 'grid'

  const groups = useMemo(() => ([
    {
      id: 'performance',
      label: 'Hiệu Suất',
      icon: '📈',
      desc: 'Báo cáo hiệu quả chuẩn Factsheet, đối chiếu VN-Index, đóng góp theo kỳ, theo mã và dòng tiền lợi nhuận',
      tabs: [
        {
          id: 'factsheet',
          label: 'Báo Cáo Hiệu Quả (Factsheet)',
          shortLabel: 'Factsheet',
          icon: '🏛️',
          desc: 'Báo cáo tổng hợp phong cách quỹ: TWR vs XIRR, tăng trưởng 100tr & Drawdown, bảng nhiệt theo tháng, Up/Down Capture & Attribution',
        },
        {
          id: 'benchmark',
          label: 'Benchmark vs VN-Index & VN30',
          shortLabel: 'vs VNI/VN30',
          icon: '⚔️',
          desc: 'So sánh đường lợi nhuận danh mục với VN-Index & VN30 kèm Alpha, Beta, Tracking Error và tỷ lệ thắng thị trường',
        },
        {
          id: 'expectancy',
          label: 'Win Rate & Expectancy',
          shortLabel: 'Expectancy',
          icon: '🎲',
          desc: 'Phân tích Win Rate, Profit Factor, Lãi/Lỗ TB và Kỳ vọng mỗi lệnh chia theo Chiến lược (Tag), Ngành và Tháng',
        },
        {
          id: 'monthly',
          label: 'Đóng Góp Theo Thời Gian',
          shortLabel: 'Theo Kỳ',
          icon: '📊',
          desc: `Lợi nhuận thực nhận theo Tháng/Quý & phân rã từng mã đóng góp ${timeWindow !== TIMEFRAME_IDS.ALL ? `(${periodLabel})` : ''}`,
        },
        {
          id: 'contribution',
          label: 'Đóng Góp Theo Mã',
          shortLabel: 'Theo Mã',
          icon: '🎯',
          desc: `Xếp hạng Top cổ phiếu đóng góp lãi/lỗ nhiều nhất ${timeWindow !== TIMEFRAME_IDS.ALL ? `(${periodLabel})` : ''}`,
        },
        {
          id: 'waterfall',
          label: 'Thác Nước Dòng Tiền',
          shortLabel: 'Thác Nước',
          icon: '🌊',
          desc: `Dòng chảy vốn: Vốn gốc → Lãi chốt → Cổ tức → Tạm tính ${timeWindow !== TIMEFRAME_IDS.ALL ? `(${periodLabel})` : ''}`,
        },
      ],
    },
    {
      id: 'risk',
      label: 'Rủi Ro & Sức Mạnh',
      icon: '🛡️',
      desc: 'Sức mạnh tương đối vs VN-Index, mô phỏng sốc thị trường What-If và sức mua thực sau lạm phát',
      tabs: [
        {
          id: 'rs_ranking',
          label: 'Sức Mạnh Tương Đối (RS)',
          shortLabel: 'RS vs VNI',
          icon: '⚡',
          desc: 'Chấm điểm sức mạnh giá 1M/3M/6M/1Y của từng mã so với VN-Index để phân loại mã dẫn dắt & suy yếu',
        },
        {
          id: 'money_flow',
          label: 'Radar Dòng Tiền Lớn',
          shortLabel: 'Dòng Tiền',
          icon: '📡',
          desc: 'Tổng hợp CMF, OBV, khoảng cách tới vùng thanh khoản POC, cảnh báo Wyckoff & VaR 95% toàn danh mục',
        },
        {
          id: 'whatif',
          label: 'Kịch Bản "Nếu... Thì"',
          shortLabel: 'What-If',
          icon: '🧪',
          desc: 'Mô phỏng sốc VN-Index theo Beta và giả lập đổi mã / cơ cấu danh mục trước khi ra lệnh',
        },
        {
          id: 'macro_alignment',
          label: 'Thuận Pha Chu Kỳ Vĩ Mô',
          shortLabel: 'Pha Vĩ Mô',
          icon: '🌐',
          desc: 'Đối chiếu tỷ trọng danh mục với pha chu kỳ kinh tế hiện tại (5 pha Regime & 10 ngành GICS) để nhận diện mã thuận pha vs ngược pha',
        },
        {
          id: 'real_return',
          label: 'Sức Mua Thực vs Lạm Phát',
          shortLabel: 'Sức Mua Thực',
          icon: '🛡️',
          desc: 'Khấu trừ lạm phát CPI theo phương trình Fisher, đo lường lượng tiền bị bào mòn và đối chiếu 4 kênh tài sản',
        },
      ],
    },
    {
      id: 'allocation',
      label: 'Phân Bổ & Chất Lượng',
      icon: '⚖️',
      desc: 'X-Ray chỉ số cơ bản danh mục vs VN-Index, cấu trúc tỷ trọng và kế hoạch tái cân bằng lô 100 cp',
      tabs: [
        {
          id: 'earnings_radar',
          label: 'Radar Mùa Báo Cáo Tài Chính',
          shortLabel: 'Mùa BCTC',
          icon: '📑',
          desc: 'Quét và xếp hạng KQKD quý mới nhất (Doanh thu & LNST CĐ mẹ YoY/QoQ, biên LN, CFO/LNST) của danh mục & Watchlist',
        },
        {
          id: 'xray',
          label: 'X-Ray Cơ Bản Danh Mục',
          shortLabel: 'X-Ray Cơ Bản',
          icon: '🔬',
          desc: 'P/E, P/B, ROE, Biên an toàn (MoS) và Cổ tức gia quyền toàn danh mục đối chiếu trực tiếp với VN-Index',
        },
        {
          id: 'philosophies',
          label: '4 Triết Lý Đầu Tư',
          shortLabel: '4 Triết Lý',
          icon: '🏛️',
          desc: 'Chấm điểm toàn danh mục theo Warren Buffett, Benjamin Graham, Peter Lynch và CANSLIM + phát hiện mã lệch chuẩn',
        },
        {
          id: 'allocation',
          label: 'Cấu Trúc Phân Bổ',
          shortLabel: 'Phân Bổ',
          icon: '🥧',
          desc: 'Tỷ trọng vốn danh mục theo Mã Cổ Phiếu hoặc theo Nhóm Ngành GICS',
        },
        {
          id: 'rebalance',
          label: 'Tương Quan & Tái Cân Bằng',
          shortLabel: 'Tái Cân Bằng',
          icon: '⚖️',
          desc: 'Ma trận tương quan Pearson 180 ngày & công cụ tái cân bằng tỷ trọng tròn lô 100 cổ phiếu',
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
      case 'benchmark':
        return (
          <BenchmarkComparisonChart
            buyOrders={buyOrders}
            sellOrders={sellOrders}
            dividends={dividends}
            portfolio={portfolio}
            marketPrices={marketPrices}
            fundamentalsMap={fundamentalsMap}
          />
        );
      case 'expectancy':
        return (
          <TradeExpectancyCard
            buyOrders={buyOrders}
            sellOrders={sellOrders}
            fundamentalsMap={fundamentalsMap}
          />
        );
      case 'monthly':
        return (
          <MonthlyPLChart
            buyOrders={buyOrders}
            sellOrders={sellOrders}
            dividends={dividends}
            onSelectSymbol={onSelectSymbolModal}
          />
        );
      case 'contribution':
        return (
          <StockContributionChart
            buyOrders={buyOrders}
            sellOrders={sellOrders}
            dividends={dividends}
            marketPrices={marketPrices}
            onSelectSymbol={onSelectSymbolModal}
          />
        );
      case 'waterfall':
        return (
          <WaterfallReturnChart
            buyOrders={buyOrders}
            sellOrders={sellOrders}
            portfolio={portfolio}
            dividends={dividends}
            marketPrices={marketPrices}
          />
        );
      case 'rs_ranking':
        return (
          <RelativeStrengthRankingCard
            portfolio={portfolio}
            watchlist={watchlist}
            marketPrices={marketPrices}
            fundamentalsMap={fundamentalsMap}
            onSelectSymbolModal={onSelectSymbolModal}
          />
        );
      case 'money_flow':
        return (
          <PortfolioMoneyFlowRadarCard
            portfolio={portfolio}
            marketPrices={marketPrices}
            fundamentalsMap={fundamentalsMap}
            onSelectSymbolModal={onSelectSymbolModal}
          />
        );
      case 'whatif':
        return (
          <PortfolioWhatIfSimulator
            portfolio={portfolio}
            marketPrices={marketPrices}
            fundamentalsMap={fundamentalsMap}
            cashBalance={cashBalance}
            onSelectSymbolModal={onSelectSymbolModal}
          />
        );
      case 'macro_alignment':
        return (
          <MacroPortfolioAlignmentCard
            portfolio={portfolio}
            marketPrices={marketPrices}
            fundamentalsMap={fundamentalsMap}
            onSelectSymbolModal={onSelectSymbolModal}
          />
        );
      case 'earnings_radar':
        return (
          <EarningsSeasonRadarCard
            portfolio={portfolio}
            watchlist={watchlist}
            fundamentalsMap={fundamentalsMap}
            onSelectSymbolModal={onSelectSymbolModal}
          />
        );
      case 'real_return':
        return (
          <RealPurchasingPowerCard
            portfolio={portfolio}
            buyOrders={buyOrders}
            sellOrders={sellOrders}
            dividends={dividends}
            marketPrices={marketPrices}
          />
        );
      case 'xray':
        return (
          <PortfolioFundamentalXRayCard
            portfolio={portfolio}
            marketPrices={marketPrices}
            fundamentalsMap={fundamentalsMap}
            onSelectSymbolModal={onSelectSymbolModal}
          />
        );
      case 'philosophies':
        return (
          <PortfolioPhilosophiesCard
            portfolio={portfolio}
            marketPrices={marketPrices}
            fundamentalsMap={fundamentalsMap}
            onSelectSymbolModal={onSelectSymbolModal}
          />
        );
      case 'allocation':
        return (
          <PortfolioChart
            portfolio={portfolio}
            fundamentalsMap={fundamentalsMap}
            marketPrices={marketPrices}
          />
        );
      case 'rebalance':
        return (
          <PortfolioCorrelationRebalancer
            portfolio={portfolio}
            marketPrices={marketPrices}
            fundamentalsMap={fundamentalsMap}
            cashBalance={cashBalance}
            onSelectSymbolModal={onSelectSymbolModal}
            onNavigateBuy={onNavigateBuy}
            onNavigateSell={onNavigateSell}
          />
        );
      default:
        return null;
    }
  };

  return (
    <div className="bg-white dark:bg-slate-900 rounded-3xl shadow-sm border border-gray-100 dark:border-slate-800 p-5 sm:p-6 space-y-4">
      {/* 1. HEADER: TIÊU ĐỀ & CHẾ ĐỘ XEM */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-gray-100 dark:border-slate-800">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="font-extrabold text-gray-800 dark:text-slate-100 text-base sm:text-lg flex items-center gap-2">
              <span>📈</span> Trung Tâm Phân Tích & Kịch Bản
            </h3>
            {timeWindow !== TIMEFRAME_IDS.ALL && (
              <span className="text-xs bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 px-2.5 py-0.5 rounded-full font-bold border border-indigo-100 dark:border-indigo-900/40">
                {periodLabel}
              </span>
            )}
          </div>
          <p className="text-xs text-gray-400 dark:text-slate-500 mt-0.5">
            {viewMode === 'tabs' ? currentTabObj.desc : `${currentGroupObj.label}: ${currentGroupObj.desc}`}
          </p>
        </div>

        {/* Chuyển đổi Dạng Tab hoặc Dạng Lưới Bento */}
        <div className="flex items-center gap-1 bg-gray-100 dark:bg-slate-800 p-1 rounded-xl text-xs self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setViewMode('tabs')}
            className={`px-2.5 sm:px-3 py-1.5 rounded-lg font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
              viewMode === 'tabs'
                ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-300 shadow-xs'
                : 'text-gray-500 dark:text-slate-400 hover:text-gray-700'
            }`}
          >
            <span>📑</span>
            <span className="sm:hidden">Tab</span>
            <span className="hidden sm:inline">Chế độ Tab</span>
          </button>

          <button
            type="button"
            onClick={() => setViewMode('grid')}
            className={`px-2.5 sm:px-3 py-1.5 rounded-lg font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
              viewMode === 'grid'
                ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-300 shadow-xs'
                : 'text-gray-500 dark:text-slate-400 hover:text-gray-700'
            }`}
          >
            <span>⊞</span>
            <span className="sm:hidden">Bento</span>
            <span className="hidden sm:inline">Lưới Bento</span>
          </button>
        </div>
      </div>

      {/* 2. TẦNG 1: 3 NHÓM CHÍNH (HIỆU SUẤT · RỦI RO & KỊCH BẢN · PHÂN BỔ) */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="inline-flex items-center gap-1 bg-gray-100 dark:bg-slate-800/90 p-1 rounded-2xl text-xs self-start flex-wrap">
          {groups.map((grp) => {
            const isSelected = grp.id === activeGroup;
            return (
              <button
                key={grp.id}
                type="button"
                onClick={() => handleSelectGroup(grp.id)}
                className={`px-3.5 py-1.5 rounded-xl font-extrabold transition-all cursor-pointer flex items-center gap-1.5 ${
                  isSelected
                    ? 'bg-indigo-600 text-white shadow-sm shadow-indigo-600/20'
                    : 'text-gray-600 dark:text-slate-300 hover:text-gray-900 dark:hover:text-white'
                }`}
              >
                <span>{grp.icon}</span>
                <span>{grp.label}</span>
                <span className={`text-[10px] px-1.5 py-0.2 rounded-full ${
                  isSelected ? 'bg-white/20 text-white' : 'bg-gray-200/80 dark:bg-slate-700 text-gray-500 dark:text-slate-400'
                }`}>
                  {grp.tabs.length}
                </span>
              </button>
            );
          })}
        </div>

        {/* TẦNG 2: TAB CON CỦA NHÓM ĐANG CHỌN (CHỈ HIỆN Ở CHẾ ĐỘ TABS) */}
        {viewMode === 'tabs' && (
          <div className="flex items-center gap-1.5 flex-wrap text-xs">
            {currentGroupObj.tabs.map((tab) => {
              const isActive = currentTabObj.id === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-3 py-1.5 rounded-xl font-bold transition-all cursor-pointer flex items-center gap-1.5 border ${
                    isActive
                      ? 'bg-indigo-50 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800 shadow-2xs'
                      : 'bg-gray-50/70 dark:bg-slate-800/60 hover:bg-gray-100 dark:hover:bg-slate-800 text-gray-600 dark:text-slate-400 border-gray-200/60 dark:border-slate-700/60'
                  }`}
                >
                  <span>{tab.icon}</span>
                  <span className="sm:hidden">{tab.shortLabel}</span>
                  <span className="hidden sm:inline">{tab.label}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* 3. NỘI DUNG BIỂU ĐỒ */}
      <Suspense fallback={<ModuleLoadingFallback />}>
      {viewMode === 'tabs' ? (
        <div className="pt-2 min-h-[380px]">
          {renderModule(currentTabObj.id)}
        </div>
      ) : (
        /* CHẾ ĐỘ LƯỚI BENTO: Đồng bộ toàn bộ module trong nhóm đang chọn */
        <div className="space-y-4 pt-2">
          {activeGroup === 'performance' && (
            <>
              <div className="bg-gray-50/60 dark:bg-slate-950/60 p-4 rounded-2xl border border-gray-100 dark:border-slate-800">
                <h4 className="font-bold text-xs uppercase tracking-wider text-gray-700 dark:text-slate-200 flex items-center gap-1.5 mb-3">
                  <span>🏛️</span> Báo Cáo Hiệu Quả Danh Mục (Factsheet)
                </h4>
                {renderModule('factsheet')}
              </div>

              <div className="bg-gray-50/60 dark:bg-slate-950/60 p-4 rounded-2xl border border-gray-100 dark:border-slate-800">
                <h4 className="font-bold text-xs uppercase tracking-wider text-gray-700 dark:text-slate-200 flex items-center gap-1.5 mb-2">
                  <span>⚔️</span> Benchmark vs VN-Index & VN30
                </h4>
                {renderModule('benchmark')}
              </div>

              <div className="bg-gray-50/60 dark:bg-slate-950/60 p-4 rounded-2xl border border-gray-100 dark:border-slate-800">
                <h4 className="font-bold text-xs uppercase tracking-wider text-gray-700 dark:text-slate-200 flex items-center gap-1.5 mb-2">
                  <span>🎲</span> Win Rate, Profit Factor & Expectancy
                </h4>
                {renderModule('expectancy')}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="bg-gray-50/60 dark:bg-slate-950/60 p-4 rounded-2xl border border-gray-100 dark:border-slate-800">
                  <h4 className="font-bold text-xs uppercase tracking-wider text-gray-700 dark:text-slate-200 flex items-center gap-1.5 mb-2">
                    <span>📊</span> Đóng Góp Lợi Nhuận Theo Kỳ
                  </h4>
                  {renderModule('monthly')}
                </div>

                <div className="bg-gray-50/60 dark:bg-slate-950/60 p-4 rounded-2xl border border-gray-100 dark:border-slate-800">
                  <h4 className="font-bold text-xs uppercase tracking-wider text-gray-700 dark:text-slate-200 flex items-center gap-1.5 mb-2">
                    <span>🎯</span> Đóng Góp Hiệu Suất Từng Mã
                  </h4>
                  {renderModule('contribution')}
                </div>

                <div className="bg-gray-50/60 dark:bg-slate-950/60 p-4 rounded-2xl border border-gray-100 dark:border-slate-800 lg:col-span-2">
                  <h4 className="font-bold text-xs uppercase tracking-wider text-gray-700 dark:text-slate-200 flex items-center gap-1.5 mb-2">
                    <span>🌊</span> Thác Nước Dòng Tiền Lợi Nhuận
                  </h4>
                  {renderModule('waterfall')}
                </div>
              </div>
            </>
          )}

          {activeGroup === 'risk' && (
            <div className="space-y-4">
              <div className="bg-gray-50/60 dark:bg-slate-950/60 p-4 rounded-2xl border border-gray-100 dark:border-slate-800">
                <h4 className="font-bold text-xs uppercase tracking-wider text-gray-700 dark:text-slate-200 flex items-center gap-1.5 mb-3">
                  <span>⚡</span> Sức Mạnh Tương Đối vs VN-Index (RS Ranking)
                </h4>
                {renderModule('rs_ranking')}
              </div>

              <div className="bg-gray-50/60 dark:bg-slate-950/60 p-4 rounded-2xl border border-gray-100 dark:border-slate-800">
                <h4 className="font-bold text-xs uppercase tracking-wider text-gray-700 dark:text-slate-200 flex items-center gap-1.5 mb-3">
                  <span>📡</span> Radar Dòng Tiền Lớn &amp; Cấu Trúc Khớp Lệnh
                </h4>
                {renderModule('money_flow')}
              </div>

              <div className="bg-gray-50/60 dark:bg-slate-950/60 p-4 rounded-2xl border border-gray-100 dark:border-slate-800">
                <h4 className="font-bold text-xs uppercase tracking-wider text-gray-700 dark:text-slate-200 flex items-center gap-1.5 mb-3">
                  <span>🧪</span> Kịch Bản "Nếu... Thì" (What-If Simulator)
                </h4>
                {renderModule('whatif')}
              </div>

              <div className="bg-gray-50/60 dark:bg-slate-950/60 p-4 rounded-2xl border border-gray-100 dark:border-slate-800">
                <h4 className="font-bold text-xs uppercase tracking-wider text-gray-700 dark:text-slate-200 flex items-center gap-1.5 mb-3">
                  <span>🌐</span> Đối Chiếu Danh Mục Với Chu Kỳ Vĩ Mô
                </h4>
                {renderModule('macro_alignment')}
              </div>

              <div className="bg-gray-50/60 dark:bg-slate-950/60 p-4 rounded-2xl border border-gray-100 dark:border-slate-800">
                <h4 className="font-bold text-xs uppercase tracking-wider text-gray-700 dark:text-slate-200 flex items-center gap-1.5 mb-3">
                  <span>🛡️</span> Sức Mua Thực Tế vs Lạm Phát
                </h4>
                {renderModule('real_return')}
              </div>
            </div>
          )}

          {activeGroup === 'allocation' && (
            <div className="space-y-4">
              <div className="bg-gray-50/60 dark:bg-slate-950/60 p-4 rounded-2xl border border-gray-100 dark:border-slate-800">
                <h4 className="font-bold text-xs uppercase tracking-wider text-gray-700 dark:text-slate-200 flex items-center gap-1.5 mb-3">
                  <span>📑</span> Radar Mùa Báo Cáo Tài Chính (Earnings Season)
                </h4>
                {renderModule('earnings_radar')}
              </div>

              <div className="bg-gray-50/60 dark:bg-slate-950/60 p-4 rounded-2xl border border-gray-100 dark:border-slate-800">
                <h4 className="font-bold text-xs uppercase tracking-wider text-gray-700 dark:text-slate-200 flex items-center gap-1.5 mb-3">
                  <span>🔬</span> X-Ray Cơ Bản Toàn Danh Mục vs VN-Index
                </h4>
                {renderModule('xray')}
              </div>

              <div className="bg-gray-50/60 dark:bg-slate-950/60 p-4 rounded-2xl border border-gray-100 dark:border-slate-800">
                <h4 className="font-bold text-xs uppercase tracking-wider text-gray-700 dark:text-slate-200 flex items-center gap-1.5 mb-3">
                  <span>🏛️</span> Chấm Điểm Danh Mục Theo 4 Triết Lý Kinh Điển
                </h4>
                {renderModule('philosophies')}
              </div>

              <div className="bg-gray-50/60 dark:bg-slate-950/60 p-4 rounded-2xl border border-gray-100 dark:border-slate-800">
                <h4 className="font-bold text-xs uppercase tracking-wider text-gray-700 dark:text-slate-200 flex items-center gap-1.5 mb-3">
                  <span>🥧</span> Cấu Trúc Phân Bổ Vốn
                </h4>
                {renderModule('allocation')}
              </div>

              <div className="bg-gray-50/60 dark:bg-slate-950/60 p-4 rounded-2xl border border-gray-100 dark:border-slate-800">
                <h4 className="font-bold text-xs uppercase tracking-wider text-gray-700 dark:text-slate-200 flex items-center gap-1.5 mb-3">
                  <span>⚖️</span> Ma Trận Tương Quan &amp; Tái Cân Bằng
                </h4>
                {renderModule('rebalance')}
              </div>
            </div>
          )}
        </div>
      )}
      </Suspense>
    </div>
  );
}
