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
                <div className="flex items-center gap-2 w-full sm:w-auto">
                  <div className="relative flex-1 sm:flex-initial">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      value={query}
                      onChange={e => setQuery(e.target.value)}
                      placeholder="Lọc mã..."
                      className="pl-8 pr-2.5 py-1.5 text-xs rounded-lg bg-[#F8F6F1] dark:bg-[#18241F] border border-[#E4DDD0] dark:border-[#23332C] w-full sm:w-36 uppercase font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-700/40"
                    />
                  </div>
                  <select
                    value={statusFilter}
                    onChange={e => setStatusFilter(e.target.value)}
                    className="text-xs font-semibold px-2.5 py-1.5 rounded-lg bg-[#F8F6F1] dark:bg-[#18241F] border border-[#E4DDD0] dark:border-[#23332C] cursor-pointer shrink-0"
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
                <div className="p-5">
                  <EmptyState
                    icon={Briefcase}
                    title="Không có vị thế phù hợp"
                    description="Thử thay đổi bộ lọc hoặc ghi nhận lệnh mua mới."
                  />
                </div>
              ) : (
                <>
                  {/* MOBILE CARD VIEW (< md) */}
                  <div className="md:hidden divide-y divide-[#EDE7DB] dark:divide-[#23332C]">
                    {rows.map(r => (
                      <div key={r.symbol} className="p-4 space-y-3">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <button
                              type="button"
                              onClick={() => openStockLedger(r.symbol)}
                              className="font-extrabold text-base text-[#0F3D2E] dark:text-emerald-400 hover:underline cursor-pointer"
                            >
                              {r.symbol}
                            </button>
                            <div className="text-[11px] text-[#5C6860] dark:text-[#8FA399] tabular-nums mt-0.5">
                              {r.totalQty.toLocaleString()} cp · Thị giá <b className="text-[#12261E] dark:text-[#F4F1EA]">{fmtMoney(r.curPrice)}đ</b>
                            </div>
                          </div>
                          <div className="text-right tabular-nums">
                            <div className={`text-sm font-extrabold ${r.pl >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                              {maskMoney(Math.round(r.pl), r.pl >= 0 ? '+' : '')}
                            </div>
                            <div className={`text-[11px] font-bold ${r.plPct >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'}`}>
                              {r.plPct >= 0 ? '+' : ''}{r.plPct.toFixed(1)}%
                            </div>
                          </div>
                        </div>

                        <div className="grid grid-cols-3 gap-2 text-xs bg-[#F8F6F1] dark:bg-[#18241F] rounded-lg p-2.5">
                          <div>
                            <span className="text-[10px] text-[#6B746B] dark:text-[#8FA399] block">Giá vốn TB</span>
                            <span className="font-bold tabular-nums">{fmtMoney(Math.round(r.avgCost))}đ</span>
                          </div>
                          <div>
                            <span className="text-[10px] text-[#6B746B] dark:text-[#8FA399] block">MoS</span>
                            <span className={`font-bold tabular-nums ${r.mos !== null && r.mos >= 10 ? 'text-emerald-700 dark:text-emerald-400' : ''}`}>
                              {r.mos !== null ? `${r.mos >= 0 ? '+' : ''}${r.mos}%` : '—'}
                            </span>
                          </div>
                          <div>
                            <span className="text-[10px] text-[#6B746B] dark:text-[#8FA399] block">Chặn lãi</span>
                            <span className="font-bold tabular-nums">
                              {r.protection ? `${fmtMoney(r.protection.stopPrice)}đ` : '—'}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-3">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="text-[11px] text-[#5C6860] dark:text-[#8FA399] shrink-0">Tỷ trọng:</span>
                            <WeightBar weightPct={r.weightPct} />
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => onOpenResearch(r.symbol)}
                              className="px-2.5 py-1.5 rounded-lg text-xs bg-[#F3EFE6] dark:bg-[#1B2823] text-[#12261E] dark:text-[#F4F1EA] font-semibold cursor-pointer"
                            >
                              Soi
                            </button>
                            <button
                              type="button"
                              onClick={() => onOpenTrade('buy', r.symbol)}
                              className="px-2.5 py-1.5 rounded-lg text-xs bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 font-semibold cursor-pointer"
                            >
                              Mua
                            </button>
                            <button
                              type="button"
                              onClick={() => onOpenTrade('sell', r.symbol)}
                              className="px-2.5 py-1.5 rounded-lg text-xs bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 font-semibold cursor-pointer"
                            >
                              Bán
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* DESKTOP & TABLET TABLE VIEW (>= md) */}
                  <div className="hidden md:block overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead className="bg-[#F5F1E8] dark:bg-[#18241F] text-[#5C6860] dark:text-[#8FA399] uppercase text-[10px] font-bold border-b border-[#EDE7DB] dark:border-[#23332C]">
                        <tr>
                          <th className="text-left px-4 py-3 whitespace-nowrap">Mã CP</th>
                          <th className="text-right px-3 py-3 whitespace-nowrap">SL</th>
                          <th className="text-right px-3 py-3 whitespace-nowrap">Vốn TB / Thị giá</th>
                          <th className="text-right px-3 py-3 whitespace-nowrap">Lãi / Lỗ</th>
                          <th className="text-right px-3 py-3 whitespace-nowrap" title="Tỷ trọng vốn gốc đã giải ngân trên tổng vốn mua cổ phiếu">Tỷ trọng vốn</th>
                          <th className="text-right px-3 py-3 whitespace-nowrap">MoS</th>
                          <th className="text-left px-3 py-3 whitespace-nowrap">Kỷ luật dừng</th>
                          <th className="text-right px-4 py-3 whitespace-nowrap">Thao tác</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F1ECE2] dark:divide-[#23332C]">
                        {rows.map(r => (
                          <tr key={r.symbol} className="hover:bg-[#F8F6F1]/80 dark:hover:bg-[#1B2823]/60 transition-colors">
                            <td className="px-4 py-3 whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => openStockLedger(r.symbol)}
                                className="font-extrabold text-sm text-[#0F3D2E] dark:text-emerald-400 hover:underline cursor-pointer"
                              >
                                {r.symbol}
                              </button>
                            </td>
                            <td className="px-3 py-3 text-right font-semibold tabular-nums whitespace-nowrap">{r.totalQty.toLocaleString()}</td>
                            <td className="px-3 py-3 text-right tabular-nums whitespace-nowrap">
                              <div className="font-semibold text-[#12261E] dark:text-[#F4F1EA]">{fmtMoney(r.curPrice)}đ</div>
                              <div className="text-[10px] text-[#6B746B] dark:text-[#8FA399]">Vốn: {fmtMoney(Math.round(r.avgCost))}đ</div>
                            </td>
                            <td className="px-3 py-3 text-right tabular-nums whitespace-nowrap">
                              <div className={`font-bold ${r.pl >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                                {maskMoney(Math.round(r.pl), r.pl >= 0 ? '+' : '')}
                              </div>
                              <div className={`text-[10px] font-semibold ${r.plPct >= 0 ? 'text-emerald-600/80' : 'text-rose-500/80'}`}>
                                {r.plPct >= 0 ? '+' : ''}{r.plPct.toFixed(1)}%
                              </div>
                            </td>
                            <td className="px-3 py-3 text-right whitespace-nowrap">
                              <WeightBar weightPct={r.weightPct} />
                            </td>
                            <td className="px-3 py-3 text-right font-bold tabular-nums whitespace-nowrap">
                              {r.mos !== null ? (
                                <span className={r.mos >= 10 ? 'text-emerald-700 dark:text-emerald-400' : 'text-[#5C6860] dark:text-[#8FA399]'}>
                                  {r.mos >= 0 ? `+${r.mos}%` : `${r.mos}%`}
                                </span>
                              ) : '—'}
                            </td>
                            <td className="px-3 py-3 whitespace-nowrap">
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
                                className="px-2 py-1 rounded-lg bg-[#F3EFE6] dark:bg-[#1B2823] hover:bg-[#E7E0D2] dark:hover:bg-[#23332C] text-[#12261E] dark:text-[#F4F1EA] font-semibold cursor-pointer"
                              >
                                Soi
                              </button>
                              <button
                                type="button"
                                onClick={() => onOpenTrade('buy', r.symbol)}
                                className="px-2 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 font-semibold cursor-pointer"
                              >
                                Mua
                              </button>
                              <button
                                type="button"
                                onClick={() => onOpenTrade('sell', r.symbol)}
                                className="px-2 py-1 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 font-semibold cursor-pointer"
                              >
                                Bán
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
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
