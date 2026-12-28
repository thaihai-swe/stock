import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Bell,
  Gift,
  Pencil,
  Plus,
  RefreshCw,
  ShieldAlert,
  TrendingDown,
  TrendingUp,
  Wallet,
  X,
} from 'lucide-react';
import { Badge, Metric, TimeFilterBar, useTimeRangeFilter, filterByDateRange } from '../../shared/ui/index.js';
import { useCorporateActionSuggestionsQuery } from '../../shared/data/useAppData.js';
import { evaluatePortfolioProtections } from '../../utils/riskRewardAdvisor.js';
import { computeTotalHoldingCost } from '../../utils/stockAnalytics.js';
import { updateCashBalance } from '../../utils/api.js';
import { fmtDate, fmtMoney } from '../../utils/format.js';
import { useToast } from '../../context/ToastContext.jsx';
import Modal from '../common/Modal.jsx';

export default function PortfolioOverviewHeader({
  data,
  pricesMap = {},
  pricesSession = null,
  fundamentalsMap = {},
  privacyMode = false,
  isRefreshingPrices = false,
  onRefreshPrices,
  onSuccess,
  onOpenResearch,
  onOpenTrade,
}) {
  const { showToast } = useToast();
  const tf = useTimeRangeFilter();
  const [dismissAlerts, setDismissAlerts] = useState(false);

  const {
    buyOrders = [],
    sellOrders = [],
    portfolio = [],
    dividends = [],
    watchlist = [],
    settings = {},
  } = data || {};

  const initialCash = Number(settings?.cashBalance ?? data?.cashBalance ?? 0);
  const [cashBalance, setCashBalance] = useState(initialCash);
  const [isEditCashOpen, setIsEditCashOpen] = useState(false);
  const [cashInput, setCashInput] = useState('');
  const [savingCash, setSavingCash] = useState(false);

  useEffect(() => {
    setCashBalance(initialCash);
  }, [initialCash]);

  const { data: caSugRes } = useCorporateActionSuggestionsQuery(buyOrders.length > 0);
  const caSuggestions = caSugRes?.suggestions || [];

  const maskMoney = (v, prefix = '') => (privacyMode ? '••••••đ' : `${prefix}${fmtMoney(Math.round(v || 0))}đ`);

  const summary = useMemo(() => {
    const holdingCost = computeTotalHoldingCost(buyOrders, sellOrders);
    let marketValue = 0;

    portfolio.forEach(p => {
      const curPrice = Number(pricesMap[p.symbol]?.price || p.avgCost || 0);
      marketValue += p.totalQty * curPrice;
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
    };
  }, [buyOrders, sellOrders, portfolio, dividends, pricesMap, cashBalance, tf.startDate, tf.endDate]);

  // Gom cảnh báo cần xử lý (Trailing Stop + Watchlist + Sự kiện quyền)
  const actionAlerts = useMemo(() => {
    const list = [];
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
            icon: ShieldAlert,
            title: `${it.symbol}: ${it.isTriggered ? 'Chạm ngưỡng' : 'Sát ngưỡng'} ${it.modeLabel}`,
            detail: `Thị giá ${fmtMoney(it.marketPrice)}đ · Mốc dừng ${fmtMoney(it.stopPrice)}đ (${it.currentPLPct >= 0 ? '+' : ''}${it.currentPLPct.toFixed(1)}%)`,
            actionLabel: 'Xử lý',
            onAction: () => onOpenTrade('sell', it.symbol),
          });
        });
    }

    watchlist.forEach(w => {
      const p = Number(pricesMap[w.symbol]?.price || 0);
      if (p <= 0) return;
      if (w.targetBuyPrice && p <= w.targetBuyPrice) {
        list.push({
          id: `watch_buy_${w.symbol}`,
          icon: Bell,
          title: `${w.symbol} vào vùng giá mua mục tiêu`,
          detail: `Thị giá ${fmtMoney(p)}đ ≤ mục tiêu ${fmtMoney(w.targetBuyPrice)}đ`,
          actionLabel: 'Mua ngay',
          onAction: () => onOpenTrade('buy', w.symbol),
        });
      } else if (w.targetSellPrice && p >= w.targetSellPrice) {
        list.push({
          id: `watch_sell_${w.symbol}`,
          icon: Bell,
          title: `${w.symbol} chạm giá bán mục tiêu`,
          detail: `Thị giá ${fmtMoney(p)}đ ≥ mục tiêu ${fmtMoney(w.targetSellPrice)}đ`,
          actionLabel: 'Xem mã',
          onAction: () => onOpenResearch(w.symbol),
        });
      }
    });

    caSuggestions.slice(0, 3).forEach(s => {
      list.push({
        id: `ca_${s.suggestionKey}`,
        icon: Gift,
        title: `${s.symbol} có sự kiện quyền chưa hạch toán`,
        detail: `${s.title} · GDKHQ ${fmtDate(s.exDate)} · SL hưởng quyền: ${s.eligibleQty.toLocaleString()} cp`,
        actionLabel: 'Hạch toán',
        onAction: () => onOpenTrade('dividend', s.symbol),
      });
    });

    return list;
  }, [portfolio, pricesMap, fundamentalsMap, watchlist, caSuggestions, onOpenTrade, onOpenResearch]);

  const openEditCashModal = () => {
    setCashInput(String(Math.round(cashBalance || 0)));
    setIsEditCashOpen(true);
  };

  async function handleSaveCash(e) {
    e.preventDefault();
    const cleaned = Number(String(cashInput).replace(/[.,\s]/g, ''));
    if (Number.isNaN(cleaned)) {
      showToast('Vui lòng nhập số tiền hợp lệ.', 'error');
      return;
    }
    setSavingCash(true);
    try {
      await updateCashBalance(cleaned);
      setCashBalance(cleaned);
      setIsEditCashOpen(false);
      showToast(`Đã cập nhật số dư tiền mặt: ${fmtMoney(cleaned)}đ`, 'success');
      if (onSuccess) onSuccess();
    } catch (err) {
      showToast(err.message || 'Không thể cập nhật số dư tiền mặt', 'error');
    } finally {
      setSavingCash(false);
    }
  }

  return (
    <div className="space-y-4">
      {/* 1. Thanh Tác Vụ Nhanh + Bộ Lọc Thời Gian */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <TimeFilterBar
            preset={tf.preset}
            startDate={tf.startDate}
            endDate={tf.endDate}
            onSelectPreset={tf.selectPreset}
            onChangeDates={tf.updateCustomDates}
            onReset={tf.reset}
            compact
          />
          {pricesSession && (
            <Badge tone={pricesSession.isOpen ? 'positive' : 'neutral'}>
              {pricesSession.label}
            </Badge>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={openEditCashModal}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 text-xs font-semibold transition-colors cursor-pointer"
            title="Chỉnh sửa số dư tiền mặt khả dụng (hoặc dư nợ margin âm)"
          >
            <Pencil className="w-3.5 h-3.5 text-[#0F3D2E] dark:text-emerald-400" />
            <span>Sửa tiền mặt</span>
          </button>

          {onRefreshPrices && (
            <button
              type="button"
              onClick={onRefreshPrices}
              disabled={isRefreshingPrices}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#FFFEFB] dark:bg-[#141E1A] hover:bg-[#F3EFE6] dark:hover:bg-[#1B2823] text-[#12261E] dark:text-[#F4F1EA] border border-[#E4DDD0] dark:border-[#23332C] text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
              title="Cập nhật thị giá khớp lệnh mới nhất"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRefreshingPrices ? 'animate-spin text-[#0F3D2E] dark:text-emerald-400' : ''}`} />
              <span className="hidden sm:inline">Cập nhật giá</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => onOpenTrade('buy')}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0F3D2E] hover:bg-[#195944] text-[#F8F6F1] text-xs font-bold transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Mua vào</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenTrade('sell')}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#BE123C] hover:bg-[#9F1239] text-[#FFF5F6] text-xs font-bold transition-colors cursor-pointer"
          >
            <ArrowUpRight className="w-3.5 h-3.5" />
            <span>Bán ra</span>
          </button>
        </div>
      </div>

      {/* 2. 4 KPI Tài Sản Cốt Lõi */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
        <Metric
          label="Tổng Tài Sản Ròng (NAV)"
          value={maskMoney(summary.nav)}
          subtext={`Cổ phiếu: ${maskMoney(summary.marketValue)} · ${portfolio.length} mã`}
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
        <div
          onClick={openEditCashModal}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => e.key === 'Enter' && openEditCashModal()}
          className="cursor-pointer group"
          title="Bấm để chỉnh sửa số dư tiền mặt"
        >
          <Metric
            label="Tiền Mặt Khả Dụng (Bấm để sửa)"
            value={maskMoney(cashBalance)}
            delta={`${summary.cashPct.toFixed(1)}% NAV`}
            deltaTone={cashBalance < 0 ? 'negative' : summary.cashPct >= 10 ? 'info' : 'warning'}
            subtext={cashBalance < 0 ? 'Đang sử dụng Margin (âm tiền mặt)' : 'Bấm để điều chỉnh số dư tiền mặt'}
            icon={Pencil}
            className="group-hover:border-[#0F3D2E] dark:group-hover:border-emerald-500 transition-colors"
          />
        </div>
      </div>

      {/* 3. Dải Cảnh Báo Thông Minh (Chỉ hiển thị khi có cảnh báo) */}
      {actionAlerts.length > 0 && !dismissAlerts && (
        <div className="bg-amber-50/70 dark:bg-amber-950/20 rounded-2xl border border-amber-200/80 dark:border-amber-900/50 p-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold text-amber-900 dark:text-amber-200">
              <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
              <span>Cần Lưu Ý ({actionAlerts.length} mục)</span>
            </div>
            <button
              type="button"
              onClick={() => setDismissAlerts(true)}
              className="text-amber-600/70 hover:text-amber-800 dark:hover:text-amber-200 p-1 rounded-lg cursor-pointer"
              title="Ẩn tạm thời"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
            {actionAlerts.slice(0, 6).map(al => {
              const Icon = al.icon;
              return (
                <div
                  key={al.id}
                  className="bg-white/90 dark:bg-slate-900/80 rounded-xl p-2.5 border border-amber-200/60 dark:border-slate-700 flex items-center justify-between gap-2.5"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                      <Icon className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                      <span className="truncate">{al.title}</span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">{al.detail}</p>
                  </div>
                  <button
                    type="button"
                    onClick={al.onAction}
                    className="shrink-0 px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 text-indigo-700 dark:text-indigo-300 text-[11px] font-bold cursor-pointer"
                  >
                    {al.actionLabel}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 4. Modal Chỉnh Sửa Số Dư Tiền Mặt */}
      <Modal
        isOpen={isEditCashOpen}
        onClose={() => !savingCash && setIsEditCashOpen(false)}
        size="sm"
        headerContent={
          <div className="flex items-center gap-2 text-sm font-extrabold text-slate-900 dark:text-white">
            <Wallet className="w-4 h-4 text-indigo-500" />
            <span>Điều Chỉnh Số Dư Tiền Mặt (VNĐ)</span>
          </div>
        }
      >
        <form onSubmit={handleSaveCash} className="p-5 space-y-4">
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1.5">
              Số dư tiền mặt hiện tại (nhập số âm nếu đang vay Margin)
            </label>
            <input
              type="number"
              step="1000"
              value={cashInput}
              onChange={e => setCashInput(e.target.value)}
              placeholder="VD: 50000000"
              autoFocus
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-extrabold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
            {cashInput !== '' && !Number.isNaN(Number(cashInput)) && (
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">
                Hiển thị: <b className="text-indigo-600 dark:text-indigo-400">{fmtMoney(Number(cashInput))}đ</b>
              </p>
            )}
          </div>

          <div className="flex flex-wrap gap-1.5">
            {[
              { label: '+10 triệu', delta: 10_000_000 },
              { label: '+50 triệu', delta: 50_000_000 },
              { label: '-10 triệu', delta: -10_000_000 },
              { label: 'Đặt về 0đ', setTo: 0 },
            ].map(btn => (
              <button
                key={btn.label}
                type="button"
                onClick={() => {
                  if (btn.setTo !== undefined) setCashInput(String(btn.setTo));
                  else setCashInput(String((Number(cashInput) || 0) + btn.delta));
                }}
                className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-indigo-50 dark:hover:bg-indigo-950/60 text-slate-700 dark:text-slate-300 text-[11px] font-bold cursor-pointer"
              >
                {btn.label}
              </button>
            ))}
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setIsEditCashOpen(false)}
              disabled={savingCash}
              className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              Huỷ
            </button>
            <button
              type="submit"
              disabled={savingCash}
              className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-xs cursor-pointer disabled:opacity-50"
            >
              {savingCash ? 'Đang lưu...' : 'Lưu số dư'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
