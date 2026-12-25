import { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import {
  BarChart2,
  Briefcase,
  ChevronDown,
  ChevronUp,
  FileText,
  PieChart,
  Search,
  Shield,
  TrendingUp,
} from 'lucide-react';
import { Badge, Card, EmptyState, Tabs, WeightBar } from '../../shared/ui/index.js';
import { TabSkeleton } from '../../components/common/SkeletonLoader.jsx';
import PortfolioOverviewHeader from '../../components/dashboard/PortfolioOverviewHeader.jsx';
import { evaluatePortfolioProtections } from '../../utils/riskRewardAdvisor.js';
import { fmtMoney } from '../../utils/format.js';

const SmartProfitProtectionAdvisor = lazy(() => import('../../components/dashboard/SmartProfitProtectionAdvisor.jsx'));
const PerformanceHubView = lazy(() => import('../../components/dashboard/PerformanceHubView.jsx'));
const PortfolioChart = lazy(() => import('../../components/charts/PortfolioChart.jsx'));
const PortfolioCorrelationRebalancer = lazy(() => import('../../components/dashboard/PortfolioCorrelationRebalancer.jsx'));
const PortfolioStressTestCard = lazy(() => import('../../components/dashboard/PortfolioStressTestCard.jsx'));
const PortfolioXRayV2Card = lazy(() => import('../../components/dashboard/PortfolioXRayV2Card.jsx'));
const PortfolioWhatIfV2Card = lazy(() => import('../../components/dashboard/PortfolioWhatIfV2Card.jsx'));
const MacroPortfolioAlignmentV2Card = lazy(() => import('../../components/dashboard/MacroPortfolioAlignmentV2Card.jsx'));
const PeriodicReportView = lazy(() => import('../../components/dashboard/PeriodicReportView.jsx'));
const PerStockPerformanceView = lazy(() => import('../../components/dashboard/PerStockPerformanceView.jsx'));

export default function PortfolioPage({
  data,
  pricesMap = {},
  pricesSession = null,
  fundamentalsMap = {},
  privacyMode = false,
  isRefreshingPrices = false,
  onRefreshPrices,
  onSuccess,
  initialSubTab = 'positions',
  onSubTabChange,
  onOpenResearch,
  onOpenTrade,
  onInspectStock,
}) {
  const maskMoney = (v, prefix = '') => (privacyMode ? '••••••đ' : `${prefix}${fmtMoney(v)}đ`);
  const [subTab, setSubTab] = useState(initialSubTab); // 'positions' | 'stocks' | 'performance' | 'risk' | 'report'
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'profit' | 'loss'
  const [showFullStops, setShowFullStops] = useState(false);
  const openStockLedger = (sym) => { if (onInspectStock) onInspectStock(sym); };

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  const handleChangeSubTab = (next) => {
    setSubTab(next);
    if (onSubTabChange) onSubTabChange(next);
  };

  const {
    buyOrders = [],
    sellOrders = [],
    portfolio = [],
    dividends = [],
    corporateActions = [],
    watchlist = [],
    settings = {},
  } = data || {};
  const cashBalance = Number(settings?.cashBalance ?? data?.cashBalance ?? 0);

  const protectionMap = useMemo(() => {
    if (portfolio.length === 0) return {};
    const { items = [] } = evaluatePortfolioProtections({
      portfolio,
      marketPrices: pricesMap,
      fundamentalsMap,
      watchlist,
    });
    const map = {};
    items.forEach(it => { map[it.symbol] = it; });
    return map;
  }, [portfolio, pricesMap, fundamentalsMap, watchlist]);

  const rows = useMemo(() => {
    const totalStockCost = portfolio.reduce((sum, p) => {
      const cost = p.totalCost || p.totalQty * p.avgCost;
      return sum + cost;
    }, 0);

    return portfolio
      .map(p => {
        const curPrice = Number(pricesMap[p.symbol]?.price || p.avgCost || 0);
        const marketValue = p.totalQty * curPrice;
        const cost = p.totalCost || p.totalQty * p.avgCost;
        const pl = marketValue - cost;
        const plPct = cost > 0 ? (pl / cost) * 100 : 0;
        const weightPct = totalStockCost > 0 ? (cost / totalStockCost) * 100 : 0;
        const mos = fundamentalsMap[p.symbol]?.valuation?.marginOfSafety ?? null;
        return { ...p, curPrice, marketValue, cost, pl, plPct, weightPct, mos, protection: protectionMap[p.symbol] };
      })
      .filter(r => {
        if (query.trim() && !r.symbol.includes(query.trim().toUpperCase())) return false;
        if (statusFilter === 'profit' && r.pl < 0) return false;
        if (statusFilter === 'loss' && r.pl >= 0) return false;
        return true;
      })
      .sort((a, b) => b.cost - a.cost);
  }, [portfolio, pricesMap, fundamentalsMap, protectionMap, query, statusFilter]);

  return (
    <div className="space-y-5">
      {/* Header + 4 Tabs (Max 2 levels) */}
      <div className="no-print flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900 dark:text-white tracking-tight">Danh Mục</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Quản trị vị thế nắm giữ, đối chiếu hiệu quả với quỹ ETF, kiểm soát rủi ro và xuất báo cáo định kỳ
          </p>
        </div>
        <Tabs
          activeId={subTab}
          onChange={handleChangeSubTab}
          items={[
            { id: 'positions', label: 'Vị Thế', icon: Briefcase, count: portfolio.length },
            { id: 'stocks', label: 'Hiệu Quả Từng Mã', icon: BarChart2 },
            { id: 'performance', label: 'Báo Cáo Hiệu Quả', icon: TrendingUp },
            { id: 'risk', label: 'Rủi Ro & Phân Bổ', icon: Shield },
            { id: 'report', label: 'Xuất Báo Cáo', icon: FileText },
          ]}
        />
      </div>

      <Suspense fallback={<TabSkeleton />}>
        {/* TAB 1: VỊ THẾ (TRANG CHỦ DANH MỤC: KPI + SỬA TIỀN MẶT + CẢNH BÁO + BẢNG VỊ THẾ) */}
        {subTab === 'positions' && (
          <div className="space-y-5">
            <PortfolioOverviewHeader
              data={data}
              pricesMap={pricesMap}
              pricesSession={pricesSession}
              fundamentalsMap={fundamentalsMap}
              privacyMode={privacyMode}
              isRefreshingPrices={isRefreshingPrices}
              onRefreshPrices={onRefreshPrices}
              onSuccess={onSuccess}
              onOpenResearch={onOpenResearch}
              onOpenTrade={onOpenTrade}
            />

            <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
              <Card
                className="xl:col-span-8"
                title="Danh Sách Vị Thế Nắm Giữ"
              subtitle="Bấm vào mã để mở Sổ cái FIFO; bấm Soi để mở Hồ sơ định giá"
              action={
                <div className="flex items-center gap-2 flex-wrap">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      value={query}
                      onChange={e => setQuery(e.target.value)}
                      placeholder="Lọc mã..."
                      className="pl-8 pr-2.5 py-1.5 text-xs rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 w-28 sm:w-36 uppercase font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                  <select
                    value={statusFilter}
                    onChange={e => setStatusFilter(e.target.value)}
                    className="text-xs font-semibold px-2.5 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 cursor-pointer"
                  >
                    <option value="all">Tất cả</option>
                    <option value="profit">Đang lãi</option>
                    <option value="loss">Đang âm</option>
                  </select>
                </div>
              }
              bodyClassName="p-0"
            >
              {rows.length === 0 ? (
                <EmptyState
                  icon={Briefcase}
                  title="Không có vị thế phù hợp"
                  description="Thử thay đổi bộ lọc hoặc ghi nhận lệnh mua mới."
                />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-500 dark:text-slate-400 uppercase text-[10px] border-b border-slate-100 dark:border-slate-800">
                      <tr>
                        <th className="text-left px-4 py-3">Mã CP</th>
                        <th className="text-right px-3 py-3">SL</th>
                        <th className="text-right px-3 py-3">Vốn TB / Thị giá</th>
                        <th className="text-right px-3 py-3">Lãi / Lỗ</th>
                        <th className="text-right px-3 py-3" title="Tỷ trọng vốn gốc đã giải ngân trên tổng vốn mua cổ phiếu">Tỷ trọng vốn</th>
                        <th className="text-right px-3 py-3">MoS</th>
                        <th className="text-left px-3 py-3">Kỷ luật dừng</th>
                        <th className="text-right px-4 py-3">Thao tác</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {rows.map(r => (
                        <tr key={r.symbol} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                          <td className="px-4 py-3">
                            <button
                              type="button"
                              onClick={() => openStockLedger(r.symbol)}
                              className="font-extrabold text-sm text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                            >
                              {r.symbol}
                            </button>
                          </td>
                          <td className="px-3 py-3 text-right font-semibold">{r.totalQty.toLocaleString()}</td>
                          <td className="px-3 py-3 text-right">
                            <div className="font-semibold text-slate-900 dark:text-slate-100">{fmtMoney(r.curPrice)}đ</div>
                            <div className="text-[10px] text-slate-400">Vốn: {fmtMoney(Math.round(r.avgCost))}đ</div>
                          </td>
                          <td className="px-3 py-3 text-right">
                            <div className={`font-bold ${r.pl >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'}`}>
                              {maskMoney(Math.round(r.pl), r.pl >= 0 ? '+' : '')}
                            </div>
                            <div className={`text-[10px] font-semibold ${r.plPct >= 0 ? 'text-emerald-600/80' : 'text-rose-500/80'}`}>
                              {r.plPct >= 0 ? '+' : ''}{r.plPct.toFixed(1)}%
                            </div>
                          </td>
                          <td className="px-3 py-3 text-right">
                            <WeightBar weightPct={r.weightPct} />
                          </td>
                          <td className="px-3 py-3 text-right font-bold">
                            {r.mos !== null ? (
                              <span className={r.mos >= 10 ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-500'}>
                                {r.mos >= 0 ? `+${r.mos}%` : `${r.mos}%`}
                              </span>
                            ) : '—'}
                          </td>
                          <td className="px-3 py-3">
                            {r.protection ? (
                              <Badge tone={r.protection.isTriggered ? 'negative' : r.protection.isWarning ? 'warning' : 'neutral'}>
                                {fmtMoney(r.protection.stopPrice)}đ
                              </Badge>
                            ) : '—'}
                          </td>
                          <td className="px-4 py-3 text-right whitespace-nowrap space-x-1">
                            <button
                              type="button"
                              onClick={() => onOpenResearch(r.symbol)}
                              className="px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-indigo-50 text-slate-700 dark:text-slate-200 font-semibold cursor-pointer"
                            >
                              Soi
                            </button>
                            <button
                              type="button"
                              onClick={() => onOpenTrade('buy', r.symbol)}
                              className="px-2 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 font-semibold cursor-pointer"
                            >
                              Mua
                            </button>
                            <button
                              type="button"
                              onClick={() => onOpenTrade('sell', r.symbol)}
                              className="px-2 py-1 rounded-lg bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 font-semibold cursor-pointer"
                            >
                              Bán
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              </Card>

              <Card
                className="xl:col-span-4"
                title="Biểu Đồ Phân Bổ"
                subtitle="Chuyển đổi theo Vốn Gốc, Thị Giá hoặc Nhóm Ngành"
                icon={PieChart}
              >
                <PortfolioChart
                  portfolio={portfolio}
                  marketPrices={pricesMap}
                  fundamentalsMap={fundamentalsMap}
                  onSelectSymbol={openStockLedger}
                />
              </Card>
            </div>

            {/* Progressive Disclosure: Cố vấn Chặn Lãi & Cắt Lỗ chi tiết */}
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 overflow-hidden">
              <button
                type="button"
                onClick={() => setShowFullStops(p => !p)}
                className="w-full px-5 py-3.5 flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer"
              >
                <span>Chi tiết Cố vấn Chặn Lãi (Trailing Stop) &amp; Kế hoạch Chốt lời 3 tầng</span>
                {showFullStops ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
              </button>
              {showFullStops && (
                <div className="p-4 border-t border-slate-100 dark:border-slate-800">
                  <SmartProfitProtectionAdvisor
                    portfolio={portfolio}
                    marketPrices={pricesMap}
                    fundamentalsMap={fundamentalsMap}
                    watchlist={watchlist}
                    onSelectSymbolModal={openStockLedger}
                  />
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 2: HIỆU QUẢ TỪNG MÃ (ENGINE V1 XOAY VỐN & ROI · DESIGN V2) */}
        {subTab === 'stocks' && (
          <PerStockPerformanceView
            buyOrders={buyOrders}
            sellOrders={sellOrders}
            dividends={dividends}
            marketPrices={pricesMap}
            privacyMode={privacyMode}
            onSelectSymbolModal={openStockLedger}
            onOpenResearch={onOpenResearch}
          />
        )}

        {/* TAB 3: BÁO CÁO HIỆU QUẢ HOẠT ĐỘNG (FACTSHEET · ETF · THÁC NƯỚC · EXPECTANCY · RADAR BCTC) */}
        {subTab === 'performance' && (
          <PerformanceHubView
            buyOrders={buyOrders}
            sellOrders={sellOrders}
            dividends={dividends}
            portfolio={portfolio}
            watchlist={watchlist}
            marketPrices={pricesMap}
            fundamentalsMap={fundamentalsMap}
            cashBalance={cashBalance}
            onSelectSymbolModal={openStockLedger}
            onOpenResearch={onOpenResearch}
          />
        )}

        {/* TAB 4: RỦI RO & PHÂN BỔ (VĨ MÔ 5 PHA · X-RAY · WHAT-IF · TÁI CÂN BẰNG · STRESS TEST) */}
        {subTab === 'risk' && (
          <div className="space-y-6">
            <MacroPortfolioAlignmentV2Card
              portfolio={portfolio}
              marketPrices={pricesMap}
              fundamentalsMap={fundamentalsMap}
              privacyMode={privacyMode}
              onSelectSymbolModal={openStockLedger}
            />
            <PortfolioXRayV2Card
              portfolio={portfolio}
              marketPrices={pricesMap}
              fundamentalsMap={fundamentalsMap}
              onSelectSymbol={onOpenResearch}
            />
            <PortfolioWhatIfV2Card
              portfolio={portfolio}
              marketPrices={pricesMap}
              fundamentalsMap={fundamentalsMap}
              cashBalance={cashBalance}
              privacyMode={privacyMode}
              onSelectSymbol={openStockLedger}
            />
            <PortfolioCorrelationRebalancer
              portfolio={portfolio}
              marketPrices={pricesMap}
              fundamentalsMap={fundamentalsMap}
              cashBalance={cashBalance}
              onSelectSymbolModal={openStockLedger}
              onNavigateBuy={(s) => onOpenTrade('buy', typeof s === 'string' ? s : s?.symbol)}
              onNavigateSell={(s) => onOpenTrade('sell', typeof s === 'string' ? s : s?.symbol)}
            />
            <PortfolioStressTestCard
              holdings={portfolio}
              cashBalance={cashBalance}
            />
          </div>
        )}

        {/* TAB 4: BÁO CÁO TỔNG KẾT THÁNG / QUÝ / NĂM */}
        {subTab === 'report' && (
          <PeriodicReportView
            buyOrders={buyOrders}
            sellOrders={sellOrders}
            dividends={dividends}
            corporateActions={corporateActions}
            portfolio={portfolio}
            marketPrices={pricesMap}
            fundamentalsMap={fundamentalsMap}
            cashBalance={cashBalance}
            privacyMode={privacyMode}
          />
        )}
      </Suspense>
    </div>
  );
}
