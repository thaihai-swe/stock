import { useMemo } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Bell,
  CheckCircle2,
  Gift,
  Globe,
  Plus,
  Search,
  ShieldAlert,
  TrendingDown,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { Badge, Card, EmptyState, Metric, TimeFilterBar, useTimeRangeFilter, filterByDateRange, WeightBar } from '../../shared/ui/index.js';
import {
  useCorporateActionSuggestionsQuery,
  useMacroSummaryQuery,
} from '../../shared/data/useAppData.js';
import { evaluatePortfolioProtections } from '../../utils/riskRewardAdvisor.js';
import { computeTotalHoldingCost } from '../../utils/stockAnalytics.js';
import { fmtDate, fmtMoney } from '../../utils/format.js';

export default function TodayPage({
  data,
  pricesMap = {},
  fundamentalsMap = {},
  privacyMode = false,
  onOpenResearch,
  onOpenTrade,
  onOpenMarket,
  onOpenPortfolio,
  onOpenStockPerformance,
  onInspectStock,
}) {
  const maskMoney = (v, prefix = '') => (privacyMode ? '••••••đ' : `${prefix}${fmtMoney(v)}đ`);
  const {
    buyOrders = [],
    sellOrders = [],
    portfolio = [],
    dividends = [],
    watchlist = [],
    settings = {},
  } = data || {};
  const cashBalance = Number(settings?.cashBalance ?? data?.cashBalance ?? 0);

  const { data: macroData } = useMacroSummaryQuery();
  const { data: caSugRes } = useCorporateActionSuggestionsQuery(buyOrders.length > 0);
  const caSuggestions = caSugRes?.suggestions || [];
  const tf = useTimeRangeFilter();

  // 1. Tính các KPI cốt lõi (khớp 100% với Domain Core, hỗ trợ lọc theo chu kỳ thời gian)
  const summary = useMemo(() => {
    const holdingCost = computeTotalHoldingCost(buyOrders, sellOrders);
    let marketValue = 0;

    let totalStockCost = 0;

    const holdings = portfolio.map(p => {
      const curPrice = Number(pricesMap[p.symbol]?.price || p.avgCost || 0);
      const val = p.totalQty * curPrice;
      const cost = p.totalCost || p.totalQty * p.avgCost;
      const pl = val - cost;
      const plPct = cost > 0 ? (pl / cost) * 100 : 0;
      marketValue += val;
      totalStockCost += cost;
      return { ...p, curPrice, marketValue: val, cost, pl, plPct };
    });

    const periodSells = filterByDateRange(sellOrders, tf.startDate, tf.endDate);
    const periodDivs = filterByDateRange(dividends, tf.startDate, tf.endDate);

    const nav = marketValue + cashBalance;
    const unrealizedPL = marketValue - holdingCost;
    const unrealizedPct = holdingCost > 0 ? (unrealizedPL / holdingCost) * 100 : 0;
    const realizedPL = periodSells.reduce((s, o) => s + (o.profitLoss || 0), 0);
    const cashDividends = periodDivs
      .filter(d => d.type === 'CASH')
      .reduce((s, d) => s + (d.netAmount || 0), 0);
    const totalCumulativePL = realizedPL + unrealizedPL + cashDividends;
    const cashPct = nav > 0 ? (cashBalance / nav) * 100 : 0;

    const sortedHoldings = holdings
      .map(h => ({ ...h, weightPct: totalStockCost > 0 ? (h.cost / totalStockCost) * 100 : 0 }))
      .sort((a, b) => b.cost - a.cost);

    return {
      nav,
      marketValue,
      holdingCost,
      unrealizedPL,
      unrealizedPct,
      realizedPL,
      cashDividends,
      totalCumulativePL,
      cashPct,
      holdings: sortedHoldings,
    };
  }, [buyOrders, sellOrders, portfolio, dividends, pricesMap, cashBalance, tf.startDate, tf.endDate]);

  // 2. Gom toàn bộ cảnh báo cần hành động hôm nay (Trailing Stop + Watchlist + Sự kiện quyền)
  const actionAlerts = useMemo(() => {
    const list = [];

    // 2a. Cảnh báo Trailing Stop / Cắt lỗ
    if (portfolio.length > 0) {
      const { items = [] } = evaluatePortfolioProtections({
        portfolio,
        marketPrices: pricesMap,
        fundamentalsMap,
        watchlist,
      });
      items
        .filter(it => it.isTriggered || it.isWarning)
        .forEach(it => {
          list.push({
            id: `stop_${it.symbol}`,
            tone: it.isTriggered ? 'negative' : 'warning',
            icon: ShieldAlert,
            title: `${it.symbol}: ${it.isTriggered ? 'Chạm ngưỡng' : 'Sát ngưỡng'} ${it.modeLabel}`,
            detail: `Thị giá ${fmtMoney(it.marketPrice)}đ · Mốc dừng ${fmtMoney(it.stopPrice)}đ (${it.currentPLPct >= 0 ? '+' : ''}${it.currentPLPct.toFixed(1)}%)`,
            actionLabel: 'Bán / Xử lý',
            onAction: () => onOpenTrade('sell', it.symbol),
          });
        });
    }

    // 2b. Watchlist chạm giá mục tiêu mua/bán
    watchlist.forEach(w => {
      const p = Number(pricesMap[w.symbol]?.price || 0);
      if (p <= 0) return;
      if (w.targetBuyPrice && p <= w.targetBuyPrice) {
        list.push({
          id: `watch_buy_${w.symbol}`,
          tone: 'positive',
          icon: Bell,
          title: `${w.symbol} chạm vùng giá mua mục tiêu`,
          detail: `Thị giá ${fmtMoney(p)}đ ≤ mục tiêu ${fmtMoney(w.targetBuyPrice)}đ`,
          actionLabel: 'Mua ngay',
          onAction: () => onOpenTrade('buy', w.symbol),
        });
      } else if (w.targetSellPrice && p >= w.targetSellPrice) {
        list.push({
          id: `watch_sell_${w.symbol}`,
          tone: 'info',
          icon: Bell,
          title: `${w.symbol} chạm giá bán mục tiêu`,
          detail: `Thị giá ${fmtMoney(p)}đ ≥ mục tiêu ${fmtMoney(w.targetSellPrice)}đ`,
          actionLabel: 'Xem mã',
          onAction: () => onOpenResearch(w.symbol),
        });
      }
    });

    // 2c. Sự kiện quyền chưa hạch toán
    caSuggestions.slice(0, 3).forEach(s => {
      list.push({
        id: `ca_${s.suggestionKey}`,
        tone: 'brand',
        icon: Gift,
        title: `${s.symbol} có sự kiện quyền chưa hạch toán`,
        detail: `${s.title} · GDKHQ ${fmtDate(s.exDate)} · SL hưởng quyền: ${s.eligibleQty.toLocaleString()} cp`,
        actionLabel: 'Hạch toán',
        onAction: () => onOpenTrade('dividend', s.symbol),
      });
    });

    return list;
  }, [portfolio, pricesMap, fundamentalsMap, watchlist, caSuggestions, onOpenTrade, onOpenResearch]);

  // 3. Bối cảnh thị trường 1 dòng
  const marketBrief = useMemo(() => {
    const regime = macroData?.macroRegime?.regime || macroData?.regime?.label || '';
    const vniPe = macroData?.vnindexValuation?.currentPE ?? macroData?.vnindex?.pe ?? null;
    const vniSignal = macroData?.vnindexValuation?.zoneLabel || macroData?.vnindex?.status || '';
    return { regime, vniPe, vniSignal };
  }, [macroData]);

  return (
    <div className="space-y-6">
      {/* 1. HEADER & HÀNH ĐỘNG NHANH */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">
            Hôm Nay
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Tổng quan tài sản, các cảnh báo cần xử lý và bối cảnh thị trường trong một màn hình
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onOpenTrade('buy')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-2xs transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Ghi lệnh mua</span>
          </button>
          <button
            type="button"
            onClick={() => onOpenResearch()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 text-xs font-semibold transition-colors cursor-pointer"
          >
            <Search className="w-4 h-4" />
            <span>Tra cứu mã</span>
          </button>
        </div>
      </div>

      {/* 1b. BỘ LỌC THỜI GIAN NHANH */}
      <TimeFilterBar
        preset={tf.preset}
        startDate={tf.startDate}
        endDate={tf.endDate}
        onSelectPreset={tf.selectPreset}
        onChangeDates={tf.updateCustomDates}
        onReset={tf.reset}
        compact
      />

      {/* 2. 4 CHỈ SỐ TÀI SẢN CỐT LÕI */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
        <Metric
          label="Tổng Tài Sản Ròng (NAV)"
          value={maskMoney(summary.nav)}
          subtext={`Cổ phiếu: ${maskMoney(summary.marketValue)} · ${summary.holdings.length} mã`}
          icon={Wallet}
        />
        <Metric
          label="Lãi / Lỗ Tạm Tính"
          value={maskMoney(summary.unrealizedPL, summary.unrealizedPL >= 0 ? '+' : '')}
          delta={`${summary.unrealizedPct >= 0 ? '+' : ''}${summary.unrealizedPct.toFixed(1)}%`}
          deltaTone={summary.unrealizedPL >= 0 ? 'positive' : 'negative'}
          subtext={`Giá vốn hiện giữ: ${maskMoney(summary.holdingCost)}`}
          icon={summary.unrealizedPL >= 0 ? TrendingUp : TrendingDown}
        />
        <Metric
          label={tf.isFiltered ? `Lãi / Lỗ (${tf.label})` : 'Lãi / Lỗ Tích Lũy Toàn Thời Gian'}
          value={maskMoney(summary.totalCumulativePL, summary.totalCumulativePL >= 0 ? '+' : '')}
          deltaTone={summary.totalCumulativePL >= 0 ? 'positive' : 'negative'}
          subtext={`Đã chốt: ${maskMoney(summary.realizedPL)} · Cổ tức: ${maskMoney(summary.cashDividends)}`}
          icon={ArrowUpRight}
        />
        <Metric
          label="Tiền Mặt Khả Dụng"
          value={maskMoney(cashBalance)}
          delta={`${summary.cashPct.toFixed(1)}% NAV`}
          deltaTone={summary.cashPct >= 10 ? 'info' : 'warning'}
          subtext="Sẵn sàng giải ngân / phòng thủ"
          icon={Wallet}
        />
      </div>

      {/* 3. BỐI CẢNH THỊ TRƯỜNG 1 DÒNG */}
      {(marketBrief.regime || marketBrief.vniPe) && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 flex-wrap text-xs">
            <Globe className="w-4 h-4 text-indigo-500 shrink-0" />
            <span className="font-semibold text-slate-700 dark:text-slate-200">Bối cảnh thị trường:</span>
            {marketBrief.vniPe && (
              <Badge tone="info">VN-Index P/E: {Number(marketBrief.vniPe).toFixed(2)}x</Badge>
            )}
            {marketBrief.vniSignal && <Badge tone="neutral">{marketBrief.vniSignal}</Badge>}
            {marketBrief.regime && <Badge tone="brand">Vĩ mô: {marketBrief.regime}</Badge>}
          </div>
          <button
            type="button"
            onClick={onOpenMarket}
            className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
          >
            Xem Thị Trường →
          </button>
        </div>
      )}

      {/* 4. THÂN 2 CỘT: CẦN XỬ LÝ HÔM NAY (TRÁI) & VỊ THẾ NẮM GIỮ (PHẢI) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* CỘT TRÁI: HÀNG ĐỢI HÀNH ĐỘNG */}
        <Card
          className="lg:col-span-5"
          title="Cần Xử Lý Hôm Nay"
          subtitle="Tự động tổng hợp từ Trailing Stop, Watchlist và Sự kiện quyền"
          icon={AlertTriangle}
          badge={
            <Badge tone={actionAlerts.length > 0 ? 'warning' : 'positive'}>
              {actionAlerts.length} mục
            </Badge>
          }
        >
          {actionAlerts.length === 0 ? (
            <EmptyState
              icon={CheckCircle2}
              title="Danh mục đang trong vùng an toàn"
              description="Không có mã nào chạm ngưỡng cắt lỗ/chặn lãi, chạm giá mục tiêu hay có sự kiện quyền chưa hạch toán."
            />
          ) : (
            <div className="space-y-2.5">
              {actionAlerts.map(al => {
                const Icon = al.icon;
                return (
                  <div
                    key={al.id}
                    className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-700/70 flex items-start justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-1.5">
                        <Icon className="w-3.5 h-3.5 text-slate-600 dark:text-slate-300 shrink-0" />
                        <span className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                          {al.title}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                        {al.detail}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={al.onAction}
                      className="shrink-0 px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-indigo-400 text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 transition-colors cursor-pointer"
                    >
                      {al.actionLabel}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        {/* CỘT PHẢI: DANH MỤC NẮM GIỮ GỌN SẠCH */}
        <Card
          className="lg:col-span-7"
          title="Danh Mục Đang Nắm Giữ"
          subtitle="Bấm vào mã CP để xem Sổ cái Lãi/Lỗ FIFO · Tỷ trọng tính theo tổng vốn gốc mua cổ phiếu"
          action={
            <div className="flex items-center gap-3">
              {onOpenStockPerformance && (
                <button
                  type="button"
                  onClick={onOpenStockPerformance}
                  className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                >
                  Hiệu quả từng mã →
                </button>
              )}
              <button
                type="button"
                onClick={onOpenPortfolio}
                className="text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-indigo-600 hover:underline cursor-pointer"
              >
                Phân tích ETF →
              </button>
            </div>
          }
          bodyClassName="p-0"
        >
          {summary.holdings.length === 0 ? (
            <EmptyState
              icon={Wallet}
              title="Chưa có vị thế cổ phiếu nào"
              description="Bắt đầu bằng cách ghi nhận lệnh mua đầu tiên của bạn."
              action={
                <button
                  type="button"
                  onClick={() => onOpenTrade('buy')}
                  className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer"
                >
                  + Ghi lệnh mua đầu tiên
                </button>
              }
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
                    <th className="text-right px-4 py-3">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {summary.holdings.map(h => (
                    <tr key={h.symbol} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors">
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() => (onInspectStock ? onInspectStock(h.symbol) : onOpenResearch(h.symbol))}
                          className="font-extrabold text-sm text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                          title={`Xem sổ cái lãi/lỗ FIFO của ${h.symbol}`}
                        >
                          {h.symbol}
                        </button>
                      </td>
                      <td className="px-3 py-3 text-right font-semibold text-slate-700 dark:text-slate-300">
                        {h.totalQty.toLocaleString()}
                      </td>
                      <td className="px-3 py-3 text-right">
                        <div className="font-semibold text-slate-900 dark:text-slate-100">
                          {fmtMoney(h.curPrice)}đ
                        </div>
                        <div className="text-[10px] text-slate-400">
                          Vốn: {fmtMoney(Math.round(h.avgCost))}đ
                        </div>
                      </td>
                      <td className="px-3 py-3 text-right">
                        <div className={`font-bold ${h.pl >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'}`}>
                          {maskMoney(Math.round(h.pl), h.pl >= 0 ? '+' : '')}
                        </div>
                        <div className={`text-[10px] font-semibold ${h.plPct >= 0 ? 'text-emerald-600/80' : 'text-rose-500/80'}`}>
                          {h.plPct >= 0 ? '+' : ''}{h.plPct.toFixed(1)}%
                        </div>
                      </td>
                      <td className="px-3 py-3 text-right">
                        <WeightBar weightPct={h.weightPct} />
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap space-x-1.5">
                        <button
                          type="button"
                          onClick={() => onOpenResearch(h.symbol)}
                          className="px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-indigo-50 dark:hover:bg-indigo-950/60 text-slate-700 dark:text-slate-200 font-semibold cursor-pointer"
                        >
                          Soi
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenTrade('sell', h.symbol)}
                          className="px-2 py-1 rounded-lg bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 text-rose-600 dark:text-rose-400 font-semibold cursor-pointer"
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
      </div>
    </div>
  );
}
