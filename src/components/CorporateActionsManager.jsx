import { useEffect, useMemo, useState } from 'react';
import {
  TrendingUp,
  Ticket,
  Banknote,
  Scissors,
  Sparkles,
  SlidersHorizontal,
  Search,
  AlertCircle,
  Zap,
  History,
  RotateCcw,
  Loader2,
} from 'lucide-react';
import {
  applyCorporateActionApi,
  deleteCorporateActionApi,
  fetchCorporateActionSuggestions,
} from '../utils/api.js';
import { fmtDate, fmtMoney, getTodayDate } from '../utils/format.js';
import { DIVIDEND_CASH_TAX_PCT } from '../utils/constants.js';
import { useToast } from '../context/ToastContext.jsx';
import { TimeFilterBar, useTimeRangeFilter, filterByDateRange } from '../shared/ui/index.js';

const ACTION_META = {
  STOCK_DIVIDEND: {
    label: 'Cổ tức CP / Thưởng',
    shortLabel: 'Cổ tức CP',
    Icon: TrendingUp,
    color: 'indigo',
    badgeClass: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-300',
    desc: 'Tự động tính số CP thưởng, tách phần lẻ VSD & tạo lô 0đ hạ giá vốn.',
  },
  RIGHTS_ISSUE: {
    label: 'Quyền mua ưu đãi',
    shortLabel: 'Quyền mua',
    Icon: Ticket,
    color: 'violet',
    badgeClass: 'bg-violet-100 text-violet-800 dark:bg-violet-950 dark:text-violet-300',
    desc: 'Phát hành thêm giá ưu đãi (VD: 10.000đ/cp), trừ tiền mặt & tính giá vốn TB mới.',
  },
  CASH_DIVIDEND: {
    label: 'Cổ tức tiền mặt',
    shortLabel: 'Tiền mặt',
    Icon: Banknote,
    color: 'emerald',
    badgeClass: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300',
    desc: 'Tự động khấu trừ 5% thuế TNCN và cộng tiền thực nhận vào số dư tiền mặt.',
  },
  SPLIT: {
    label: 'Chia tách CP',
    shortLabel: 'Chia tách',
    Icon: Scissors,
    color: 'amber',
    badgeClass: 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300',
    desc: 'Chia tách cổ phiếu (VD: 2:1, 3:2) giữ nguyên tổng vốn, điều chỉnh giá vốn TB.',
  },
};

const RATIO_PRESETS = {
  STOCK_DIVIDEND: [
    { label: '10% (10:1)', base: 10, receive: 1 },
    { label: '15% (100:15)', base: 100, receive: 15 },
    { label: '20% (5:1)', base: 5, receive: 1 },
    { label: '25% (4:1)', base: 4, receive: 1 },
    { label: '30% (10:3)', base: 10, receive: 3 },
  ],
  RIGHTS_ISSUE: [
    { label: '10:1 (10%)', base: 10, receive: 1 },
    { label: '5:1 (20%)', base: 5, receive: 1 },
    { label: '4:1 (25%)', base: 4, receive: 1 },
    { label: '2:1 (50%)', base: 2, receive: 1 },
    { label: '1:1 (100%)', base: 1, receive: 1 },
  ],
  SPLIT: [
    { label: '2 : 1 (Gấp đôi)', base: 1, receive: 2 },
    { label: '3 : 2 (+50%)', base: 2, receive: 3 },
    { label: '3 : 1 (Gấp ba)', base: 1, receive: 3 },
  ],
};

function computeLocalEligibleQty(symbol, exDate, buyOrders = [], sellOrders = []) {
  const sym = String(symbol || '').trim().toUpperCase();
  const cutoff = String(exDate || '').trim();
  if (!sym) return 0;

  let bought = 0;
  for (const b of buyOrders) {
    if (String(b.symbol || '').toUpperCase() !== sym) continue;
    if (!cutoff || String(b.date || '') < cutoff) {
      bought += Number(b.quantity || 0);
    }
  }
  let sold = 0;
  for (const s of sellOrders) {
    if (String(s.symbol || '').toUpperCase() !== sym) continue;
    if (!cutoff || String(s.date || '') < cutoff) {
      sold += Number(s.quantity || 0);
    }
  }
  return Math.max(0, Math.round(bought - sold));
}

export default function CorporateActionsManager({
  corporateActions = [],
  portfolio = [],
  buyOrders = [],
  sellOrders = [],
  onSuccess,
}) {
  const { showToast } = useToast();

  // Trạng thái form
  const [actionType, setActionType] = useState('STOCK_DIVIDEND');
  const [symbol, setSymbol] = useState('');
  const [exDate, setExDate] = useState(getTodayDate());
  const [settlementDate, setSettlementDate] = useState('');
  const [eligibleQty, setEligibleQty] = useState('');
  const [isCustomEligible, setIsCustomEligible] = useState(false);

  const [ratioBase, setRatioBase] = useState('100');
  const [ratioReceive, setRatioReceive] = useState('15');
  const [oddLotCashPrice, setOddLotCashPrice] = useState('0');

  const [issuePrice, setIssuePrice] = useState('10000');
  const [subscribedQty, setSubscribedQty] = useState('');
  const [isCustomSubscribed, setIsCustomSubscribed] = useState(false);

  const [cashPerShare, setCashPerShare] = useState('1000');
  const [taxPct, setTaxPct] = useState(String(DIVIDEND_CASH_TAX_PCT));
  const [note, setNote] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [deletingId, setDeletingId] = useState(null);
  const historyTf = useTimeRangeFilter();

  const filteredActions = useMemo(
    () => filterByDateRange(corporateActions, historyTf.startDate, historyTf.endDate, ca => ca.exDate || ca.createdAt),
    [corporateActions, historyTf.startDate, historyTf.endDate]
  );

  // Gợi ý sự kiện quyền tự động từ data/financials/<MÃ>.json
  const [suggestions, setSuggestions] = useState([]);
  const [loadingSuggestions, setLoadingSuggestions] = useState(false);

  useEffect(() => {
    let active = true;
    setLoadingSuggestions(true);
    fetchCorporateActionSuggestions()
      .then(res => {
        if (active && Array.isArray(res?.suggestions)) {
          setSuggestions(res.suggestions);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingSuggestions(false);
      });
    return () => { active = false; };
  }, [corporateActions.length, buyOrders.length]);

  const availableSymbols = useMemo(() => {
    const syms = new Set([
      ...(portfolio || []).map(p => p.symbol),
      ...(buyOrders || []).map(b => b.symbol),
    ].filter(Boolean));
    return Array.from(syms).sort();
  }, [portfolio, buyOrders]);

  // Tự động tính SL hưởng quyền trước ngày GDKHQ
  const autoEligibleQty = useMemo(() => {
    if (!symbol) return 0;
    const byDate = computeLocalEligibleQty(symbol, exDate, buyOrders, sellOrders);
    if (byDate > 0) return byDate;
    const held = portfolio.find(p => p.symbol === symbol);
    return held ? held.totalQty : 0;
  }, [symbol, exDate, buyOrders, sellOrders, portfolio]);

  useEffect(() => {
    if (!isCustomEligible && symbol) {
      setEligibleQty(autoEligibleQty > 0 ? String(autoEligibleQty) : '');
    }
  }, [autoEligibleQty, isCustomEligible, symbol]);

  // Chuyển loại sự kiện -> thiết lập tỷ lệ mặc định hợp lý
  function handleSwitchActionType(nextType) {
    setActionType(nextType);
    setError('');
    setIsCustomSubscribed(false);
    setSubscribedQty('');
    if (nextType === 'STOCK_DIVIDEND') {
      setRatioBase('100');
      setRatioReceive('15');
    } else if (nextType === 'RIGHTS_ISSUE') {
      setRatioBase('5');
      setRatioReceive('1');
      setIssuePrice('10000');
    } else if (nextType === 'SPLIT') {
      setRatioBase('1');
      setRatioReceive('2');
    }
  }

  // Áp dụng 1 chạm từ danh sách gợi ý
  function handleApplySuggestion(s) {
    setActionType(s.actionType);
    setSymbol(s.symbol);
    setExDate(s.exDate);
    setEligibleQty(String(s.eligibleQty));
    setIsCustomEligible(false);
    setIsCustomSubscribed(false);
    setSubscribedQty('');
    if (s.actionType === 'CASH_DIVIDEND') {
      setCashPerShare(String(s.cashPerShare || 1000));
    } else {
      setRatioBase(String(s.ratioBase || 100));
      setRatioReceive(String(s.ratioReceive || 10));
    }
    setNote(s.content ? s.content.slice(0, 120) : '');
    setError('');
    showToast(`Đã điền sẵn thông số quyền ${s.symbol} (${fmtDate(s.exDate)})`, 'info');
  }

  // Mô phỏng Before / After theo thời gian thực
  const preview = useMemo(() => {
    const sym = symbol.trim().toUpperCase();
    const elig = Math.max(0, Math.floor(Number(eligibleQty) || 0));
    const held = portfolio.find(p => p.symbol === sym);
    const beforeQty = held?.totalQty || 0;
    const beforeTotalCost = held?.totalCost || 0;
    const beforeAvgCost = held?.avgCost || 0;

    if (!sym || elig <= 0) return null;

    const rBase = Number(ratioBase) || 0;
    const rRec = Number(ratioReceive) || 0;
    const oddPrice = Math.max(0, Number(oddLotCashPrice) || 0);

    let newShares = 0;
    let maxRights = 0;
    let fractionalShares = 0;
    let oddLotCash = 0;
    let grossAmount = 0;
    let taxAmount = 0;
    let netCashImpact = 0;
    let addedCost = 0;

    if (actionType === 'STOCK_DIVIDEND') {
      if (rBase <= 0 || rRec <= 0) return null;
      const raw = elig * (rRec / rBase);
      newShares = Math.floor(raw);
      fractionalShares = Math.round((raw - newShares) * 10000) / 10000;
      oddLotCash = oddPrice > 0 ? Math.round(fractionalShares * oddPrice) : 0;
      netCashImpact = oddLotCash;
    } else if (actionType === 'RIGHTS_ISSUE') {
      if (rBase <= 0 || rRec <= 0) return null;
      const issPrc = Math.max(0, Number(issuePrice) || 0);
      if (issPrc <= 0) return null;
      const raw = elig * (rRec / rBase);
      maxRights = Math.floor(raw);
      fractionalShares = Math.round((raw - maxRights) * 10000) / 10000;
      newShares = isCustomSubscribed
        ? Math.max(0, Math.floor(Number(subscribedQty) || 0))
        : maxRights;
      grossAmount = Math.round(newShares * issPrc);
      addedCost = grossAmount;
      netCashImpact = -grossAmount;
    } else if (actionType === 'CASH_DIVIDEND') {
      const cps = Math.max(0, Number(cashPerShare) || 0);
      const tPct = Math.max(0, Math.min(50, Number(taxPct) || 0));
      if (cps <= 0) return null;
      grossAmount = Math.round(elig * cps);
      taxAmount = Math.round(grossAmount * (tPct / 100));
      netCashImpact = grossAmount - taxAmount;
    } else if (actionType === 'SPLIT') {
      if (rBase <= 0 || rRec <= rBase) return null;
      const rawAdded = elig * (rRec / rBase - 1);
      newShares = Math.floor(rawAdded);
      fractionalShares = Math.round((rawAdded - newShares) * 10000) / 10000;
      oddLotCash = oddPrice > 0 ? Math.round(fractionalShares * oddPrice) : 0;
      netCashImpact = oddLotCash;
    }

    const afterQty = beforeQty + newShares;
    const afterTotalCost = beforeTotalCost + addedCost;
    const afterAvgCost = afterQty > 0 ? afterTotalCost / afterQty : 0;
    const avgCostChangePct = beforeAvgCost > 0
      ? Math.round(((afterAvgCost - beforeAvgCost) / beforeAvgCost) * 10000) / 100
      : 0;

    return {
      newShares,
      maxRights,
      fractionalShares,
      oddLotCash,
      grossAmount,
      taxAmount,
      netCashImpact,
      beforeQty,
      beforeAvgCost: Math.round(beforeAvgCost),
      afterQty,
      afterAvgCost: Math.round(afterAvgCost),
      avgCostChangePct,
    };
  }, [
    symbol,
    eligibleQty,
    portfolio,
    actionType,
    ratioBase,
    ratioReceive,
    oddLotCashPrice,
    issuePrice,
    subscribedQty,
    isCustomSubscribed,
    cashPerShare,
    taxPct,
  ]);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');

    const sym = symbol.trim().toUpperCase();
    if (!sym) {
      setError('Vui lòng chọn hoặc nhập mã cổ phiếu.');
      return;
    }
    if (!eligibleQty || parseInt(eligibleQty, 10) <= 0) {
      setError('Số lượng cổ phiếu hưởng quyền phải lớn hơn 0.');
      return;
    }

    setLoading(true);
    try {
      const payload = {
        symbol: sym,
        actionType,
        exDate,
        settlementDate: settlementDate || '',
        eligibleQty: parseInt(eligibleQty, 10),
        ratioBase: Number(ratioBase) || 100,
        ratioReceive: Number(ratioReceive) || 0,
        oddLotCashPrice: Number(oddLotCashPrice) || 0,
        issuePrice: Number(issuePrice) || 0,
        subscribedQty: actionType === 'RIGHTS_ISSUE' && isCustomSubscribed ? parseInt(subscribedQty, 10) : undefined,
        cashPerShare: Number(cashPerShare) || 0,
        taxPct: Number(taxPct) || 0,
        note: note.trim(),
      };

      await applyCorporateActionApi(payload);
      showToast(`✅ Đã hạch toán sự kiện quyền ${ACTION_META[actionType].shortLabel} cho ${sym}!`, 'success');
      setNote('');
      setSettlementDate('');
      setIsCustomSubscribed(false);
      setSubscribedQty('');
      if (onSuccess) onSuccess();
    } catch (err) {
      setError(err.message);
      showToast('❌ ' + err.message, 'error');
    } finally {
      setLoading(false);
    }
  }

  async function handleRevert(action) {
    const meta = ACTION_META[action.actionType] || { shortLabel: action.actionType };
    const confirmed = window.confirm(
      `Bạn có chắc muốn HOÀN TÁC sự kiện quyền ${meta.shortLabel} của mã ${action.symbol} (ngày ${fmtDate(action.exDate)})?\nHệ thống sẽ xóa lô cổ phiếu / cổ tức liên kết và hoàn trả lại số dư tiền mặt.`
    );
    if (!confirmed) return;

    setDeletingId(action.id);
    try {
      await deleteCorporateActionApi(action.id);
      showToast(`↩️ Đã hoàn tác sự kiện quyền mã ${action.symbol}`, 'success');
      if (onSuccess) onSuccess();
    } catch (err) {
      showToast('❌ ' + err.message, 'error');
    } finally {
      setDeletingId(null);
    }
  }

  const currentMeta = ACTION_META[actionType];

  return (
    <div className="space-y-6">
      {/* 1. GỢI Ý SỰ KIỆN QUYỀN TỰ ĐỘNG TỪ KHO DỮ LIỆU BCTC */}
      {(loadingSuggestions || suggestions.length > 0) && (
        <div className="bg-gradient-to-br from-indigo-50 via-white to-amber-50/70 dark:from-indigo-950/40 dark:via-slate-900 dark:to-amber-950/20 rounded-3xl p-4 sm:p-5 border border-indigo-200/80 dark:border-indigo-900/60 shadow-sm space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="w-8 h-8 rounded-xl bg-indigo-100 dark:bg-indigo-900/60 text-indigo-600 dark:text-indigo-300 flex items-center justify-center shrink-0">
                <Sparkles className="w-4 h-4" />
              </span>
              <div>
                <h3 className="font-extrabold text-sm text-indigo-950 dark:text-indigo-200">
                  Phát Hiện Sự Kiện Quyền Chưa Hạch Toán ({suggestions.length})
                </h3>
                <p className="text-[11px] text-indigo-700/80 dark:text-indigo-300/70">
                  Tự động quét lịch sự kiện doanh nghiệp cho các mã bạn nắm giữ trước ngày GDKHQ
                </p>
              </div>
            </div>
          </div>

          {loadingSuggestions ? (
            <div className="text-xs text-indigo-600 dark:text-indigo-400 animate-pulse py-2">
              Đang quét sự kiện quyền cho danh mục...
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {suggestions.slice(0, 6).map(s => {
                const meta = ACTION_META[s.actionType] || ACTION_META.STOCK_DIVIDEND;
                return (
                  <div
                    key={s.suggestionKey}
                    className="flex items-center justify-between gap-3 p-3 rounded-2xl bg-white/90 dark:bg-slate-800/80 border border-indigo-100 dark:border-slate-700 shadow-2xs"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-extrabold text-xs px-2 py-0.5 rounded-lg bg-blue-100 text-blue-800 dark:bg-blue-900/60 dark:text-blue-300">
                          {s.symbol}
                        </span>
                        <span className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full ${meta.badgeClass}`}>
                          <meta.Icon className="w-3 h-3" /> {meta.shortLabel}
                        </span>
                        <span className="text-[11px] text-gray-500 dark:text-slate-400 font-semibold">
                          {fmtDate(s.exDate)}
                        </span>
                      </div>
                      <p className="text-[11px] text-gray-600 dark:text-slate-300 truncate mt-1" title={s.content}>
                        {s.actionType === 'CASH_DIVIDEND'
                          ? `${fmtMoney(s.cashPerShare)}đ/cp · SL hưởng quyền: ${s.eligibleQty.toLocaleString()} cp`
                          : `Tỷ lệ ${s.ratioBase}:${s.ratioReceive} · SL hưởng quyền: ${s.eligibleQty.toLocaleString()} cp`}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleApplySuggestion(s)}
                      className="shrink-0 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition-colors cursor-pointer shadow-2xs"
                    >
                      Áp dụng
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* 2. FORM XỬ LÝ SỰ KIỆN QUYỀN TỰ ĐỘNG */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl shadow-sm border border-gray-100 dark:border-slate-800 overflow-hidden">
        <div className="bg-gradient-to-r from-indigo-600 via-violet-600 to-amber-600 px-6 py-5 text-white">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <span className="w-10 h-10 rounded-2xl bg-white/15 backdrop-blur-xs flex items-center justify-center shrink-0">
                <SlidersHorizontal className="w-5 h-5" />
              </span>
              <div>
                <h2 className="font-extrabold text-lg sm:text-xl tracking-tight">
                  Trình Xử Lý Sự Kiện Quyền Tự Động
                </h2>
                <p className="text-indigo-100 text-xs sm:text-sm mt-0.5 font-medium">
                  Chuẩn VSD: tự động tính SL hưởng quyền, tách cổ phiếu lẻ, điều chỉnh giá vốn & hoàn tác 1 chạm
                </p>
              </div>
            </div>
            <span className="hidden sm:inline-block text-[11px] font-bold px-3 py-1 rounded-full bg-white/20 border border-white/25">
              Corporate Actions
            </span>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="p-5 sm:p-7 space-y-5">
          {/* 4 LOẠI SỰ KIỆN QUYỀN */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 p-1.5 rounded-2xl bg-gray-100 dark:bg-slate-800 border border-gray-200/80 dark:border-slate-700">
            {Object.entries(ACTION_META).map(([key, meta]) => {
              const active = actionType === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => handleSwitchActionType(key)}
                  className={`py-2.5 px-2.5 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                    active
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'text-gray-600 dark:text-slate-300 hover:text-gray-900 dark:hover:text-white'
                  }`}
                >
                  <meta.Icon className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{meta.shortLabel}</span>
                </button>
              );
            })}
          </div>

          <p className="text-xs text-gray-500 dark:text-slate-400 bg-gray-50 dark:bg-slate-800/60 px-3.5 py-2.5 rounded-2xl border border-gray-100 dark:border-slate-800 flex items-center gap-1.5 flex-wrap">
            <currentMeta.Icon className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
            <b className="text-gray-800 dark:text-slate-200">{currentMeta.label}:</b> {currentMeta.desc}
          </p>

          {/* HÀNG 1: MÃ CP, NGÀY GDKHQ, SL HƯỞNG QUYỀN */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-slate-300 mb-1.5">
                Mã Cổ Phiếu <span className="text-red-500">*</span>
              </label>
              {availableSymbols.length > 0 ? (
                <select
                  value={symbol}
                  onChange={e => {
                    setSymbol(e.target.value);
                    setIsCustomEligible(false);
                  }}
                  className="w-full bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-2xl px-4 py-3 text-sm font-extrabold uppercase text-gray-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer"
                >
                  <option value="">— Chọn mã CP —</option>
                  {availableSymbols.map(s => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              ) : (
                <input
                  value={symbol}
                  onChange={e => {
                    setSymbol(e.target.value.toUpperCase());
                    setIsCustomEligible(false);
                  }}
                  placeholder="VD: FPT, ACB, HPG..."
                  className="w-full bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-2xl px-4 py-3 text-sm uppercase font-extrabold text-gray-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              )}
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-slate-300 mb-1.5">
                Ngày GDKHQ <span className="text-red-500">*</span>
              </label>
              <input
                type="date"
                value={exDate}
                onChange={e => {
                  setExDate(e.target.value);
                  setIsCustomEligible(false);
                }}
                className="w-full bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-2xl px-4 py-3 text-sm font-bold text-gray-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-slate-300">
                  SL Hưởng Quyền <span className="text-red-500">*</span>
                </label>
                {symbol && autoEligibleQty > 0 && !isCustomEligible && (
                  <span className="text-[10px] font-bold text-indigo-600 dark:text-indigo-400">
                    Tự tính trước GDKHQ
                  </span>
                )}
              </div>
              <input
                type="number"
                min="1"
                value={eligibleQty}
                onChange={e => {
                  setEligibleQty(e.target.value);
                  setIsCustomEligible(true);
                }}
                placeholder="VD: 1000"
                className="w-full bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-2xl px-4 py-3 text-sm font-extrabold text-gray-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>

          {/* THAM SỐ CHUYÊN BIỆT THEO TỪNG LOẠI QUYỀN */}
          {(actionType === 'STOCK_DIVIDEND' || actionType === 'RIGHTS_ISSUE' || actionType === 'SPLIT') && (
            <div className="p-4 sm:p-5 rounded-3xl bg-indigo-50/60 dark:bg-indigo-950/20 border border-indigo-200/80 dark:border-indigo-900/60 space-y-4">
              {/* Chọn nhanh tỷ lệ phổ biến */}
              <div className="flex items-center flex-wrap gap-1.5">
                <span className="text-[11px] font-bold text-indigo-900 dark:text-indigo-300 mr-1">
                  Tỷ lệ nhanh:
                </span>
                {(RATIO_PRESETS[actionType] || []).map(p => (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => {
                      setRatioBase(String(p.base));
                      setRatioReceive(String(p.receive));
                      setIsCustomSubscribed(false);
                    }}
                    className={`text-[11px] font-bold px-2.5 py-1 rounded-xl border transition-all cursor-pointer ${
                      Number(ratioBase) === p.base && Number(ratioReceive) === p.receive
                        ? 'bg-indigo-600 text-white border-indigo-600'
                        : 'bg-white dark:bg-slate-800 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-slate-700 hover:bg-indigo-100 dark:hover:bg-slate-700'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-indigo-950 dark:text-indigo-200 mb-1.5">
                    {actionType === 'SPLIT' ? 'Số CP Cũ (Mẫu số)' : 'Sở Hữu (CP Cũ)'}
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0.01"
                    value={ratioBase}
                    onChange={e => setRatioBase(e.target.value)}
                    className="w-full bg-white dark:bg-slate-800 border border-indigo-200 dark:border-slate-700 rounded-2xl px-4 py-3 text-sm font-extrabold text-gray-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-indigo-950 dark:text-indigo-200 mb-1.5">
                    {actionType === 'SPLIT' ? 'Thành Số CP Mới' : 'Được Nhận / Mua Thêm'}
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0.01"
                    value={ratioReceive}
                    onChange={e => setRatioReceive(e.target.value)}
                    className="w-full bg-white dark:bg-slate-800 border border-indigo-200 dark:border-slate-700 rounded-2xl px-4 py-3 text-sm font-extrabold text-indigo-700 dark:text-indigo-300 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                {actionType === 'RIGHTS_ISSUE' ? (
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-indigo-950 dark:text-indigo-200 mb-1.5">
                      Giá Phát Hành Ưu Đãi (VNĐ) <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="number"
                      step="500"
                      min="100"
                      value={issuePrice}
                      onChange={e => setIssuePrice(e.target.value)}
                      placeholder="VD: 10000"
                      className="w-full bg-white dark:bg-slate-800 border border-indigo-200 dark:border-slate-700 rounded-2xl px-4 py-3 text-sm font-extrabold text-violet-700 dark:text-violet-300 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                ) : (
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="text-xs font-bold uppercase tracking-wider text-indigo-950 dark:text-indigo-200">
                        Giá Mua Lại CP Lẻ (VNĐ)
                      </label>
                      <button
                        type="button"
                        onClick={() => setOddLotCashPrice(oddLotCashPrice === '10000' ? '0' : '10000')}
                        className="text-[10px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                      >
                        {oddLotCashPrice === '10000' ? 'Đặt 0đ (Hủy)' : 'Mệnh giá 10k'}
                      </button>
                    </div>
                    <input
                      type="number"
                      step="1000"
                      min="0"
                      value={oddLotCashPrice}
                      onChange={e => setOddLotCashPrice(e.target.value)}
                      placeholder="0 = Hủy phần lẻ"
                      className="w-full bg-white dark:bg-slate-800 border border-indigo-200 dark:border-slate-700 rounded-2xl px-4 py-3 text-sm font-bold text-gray-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                )}
              </div>

              {/* Nếu là Quyền Mua: Cho phép chọn SL đăng ký mua thực tế (mua 1 phần hoặc 100%) */}
              {actionType === 'RIGHTS_ISSUE' && preview && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-indigo-200/60 dark:border-indigo-900/40">
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="text-xs font-bold uppercase tracking-wider text-indigo-950 dark:text-indigo-200">
                        SL Đăng Ký Mua Thực Tế (Tối đa: {preview.maxRights.toLocaleString()} cp)
                      </label>
                      {isCustomSubscribed && (
                        <button
                          type="button"
                          onClick={() => {
                            setIsCustomSubscribed(false);
                            setSubscribedQty('');
                          }}
                          className="text-[10px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                        >
                          Mua 100%
                        </button>
                      )}
                    </div>
                    <input
                      type="number"
                      min="1"
                      max={preview.maxRights || undefined}
                      value={isCustomSubscribed ? subscribedQty : String(preview.maxRights)}
                      onChange={e => {
                        setIsCustomSubscribed(true);
                        setSubscribedQty(e.target.value);
                      }}
                      className="w-full bg-white dark:bg-slate-800 border border-indigo-200 dark:border-slate-700 rounded-2xl px-4 py-2.5 text-sm font-extrabold text-gray-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-indigo-950 dark:text-indigo-200 mb-1.5">
                      Ngày CP Về Tài Khoản (Dự Kiến)
                    </label>
                    <input
                      type="date"
                      value={settlementDate}
                      onChange={e => setSettlementDate(e.target.value)}
                      className="w-full bg-white dark:bg-slate-800 border border-indigo-200 dark:border-slate-700 rounded-2xl px-4 py-2.5 text-sm font-bold text-gray-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          {actionType === 'CASH_DIVIDEND' && (
            <div className="p-4 sm:p-5 rounded-3xl bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-200/80 dark:border-emerald-900/60 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-emerald-900 dark:text-emerald-200 mb-1.5">
                  Tiền Cổ Tức / 1 CP (VNĐ) <span className="text-red-500">*</span>
                </label>
                <input
                  type="number"
                  step="100"
                  min="1"
                  value={cashPerShare}
                  onChange={e => setCashPerShare(e.target.value)}
                  placeholder="VD: 1000"
                  className="w-full bg-white dark:bg-slate-800 border border-emerald-200 dark:border-slate-700 rounded-2xl px-4 py-3 text-sm font-extrabold text-emerald-700 dark:text-emerald-300 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-emerald-900 dark:text-emerald-200 mb-1.5">
                  Thuế TNCN (%)
                </label>
                <input
                  type="number"
                  step="0.5"
                  min="0"
                  max="50"
                  value={taxPct}
                  onChange={e => setTaxPct(e.target.value)}
                  className="w-full bg-white dark:bg-slate-800 border border-emerald-200 dark:border-slate-700 rounded-2xl px-4 py-3 text-sm font-extrabold text-gray-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
            </div>
          )}

          {/* BẢNG MÔ PHỎNG TÁC ĐỘNG TRƯỚC -> SAU (IMPACT PREVIEW) */}
          {preview && (
            <div className="p-4 sm:p-5 rounded-3xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                  <Search className="w-3.5 h-3.5 text-indigo-500" /> Xem Trước Tác Động Danh Mục ({symbol.toUpperCase()})
                </span>
                {preview.fractionalShares > 0 && (
                  <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                    Phần lẻ VSD: {preview.fractionalShares} cp
                    {preview.oddLotCash > 0 ? ` (+${fmtMoney(preview.oddLotCash)}đ)` : ' (làm tròn xuống)'}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div className="bg-white dark:bg-slate-900 p-3 rounded-2xl border border-slate-200/70 dark:border-slate-700">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">Số Lượng Nắm Giữ</div>
                  <div className="font-extrabold text-sm text-slate-900 dark:text-slate-100 mt-1">
                    {preview.beforeQty.toLocaleString()} → <span className="text-indigo-600 dark:text-indigo-400">{preview.afterQty.toLocaleString()} cp</span>
                  </div>
                  {preview.newShares > 0 && (
                    <div className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">
                      +{preview.newShares.toLocaleString()} cp mới
                    </div>
                  )}
                </div>

                <div className="bg-white dark:bg-slate-900 p-3 rounded-2xl border border-slate-200/70 dark:border-slate-700">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">Giá Vốn Bình Quân</div>
                  <div className="font-extrabold text-sm text-slate-900 dark:text-slate-100 mt-1">
                    {fmtMoney(preview.beforeAvgCost)}đ → <span className="text-amber-600 dark:text-amber-400">{fmtMoney(preview.afterAvgCost)}đ</span>
                  </div>
                  {preview.avgCostChangePct !== 0 && (
                    <div className={`text-[11px] font-bold mt-0.5 ${preview.avgCostChangePct < 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'}`}>
                      {preview.avgCostChangePct > 0 ? '+' : ''}{preview.avgCostChangePct}% sau quyền
                    </div>
                  )}
                </div>

                <div className="bg-white dark:bg-slate-900 p-3 rounded-2xl border border-slate-200/70 dark:border-slate-700">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">Tác Động Tiền Mặt</div>
                  <div className={`font-extrabold text-sm mt-1 ${
                    preview.netCashImpact > 0
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : preview.netCashImpact < 0
                        ? 'text-rose-600 dark:text-rose-400'
                        : 'text-slate-600 dark:text-slate-300'
                  }`}>
                    {preview.netCashImpact > 0 ? '+' : ''}{fmtMoney(preview.netCashImpact)}đ
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    {actionType === 'RIGHTS_ISSUE'
                      ? 'Trừ tiền nộp mua quyền'
                      : actionType === 'CASH_DIVIDEND'
                        ? `Gộp ${fmtMoney(preview.grossAmount)}đ - Thuế ${fmtMoney(preview.taxAmount)}đ`
                        : preview.oddLotCash > 0
                          ? 'Tiền mua lại phần CP lẻ'
                          : 'Không phát sinh dòng tiền'}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* GHI CHÚ & NGÀY CP VỀ (cho Cổ tức CP / Chia tách) */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className={actionType === 'STOCK_DIVIDEND' || actionType === 'SPLIT' ? 'sm:col-span-2' : 'sm:col-span-3'}>
              <label className="block text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-slate-300 mb-1.5">
                Ghi Chú Sự Kiện
              </label>
              <input
                value={note}
                onChange={e => setNote(e.target.value)}
                placeholder="VD: Cổ tức năm 2025 đợt 1, Nghị quyết ĐHĐCĐ..."
                className="w-full bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-2xl px-4 py-3 text-sm text-gray-900 dark:text-slate-100 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
            {(actionType === 'STOCK_DIVIDEND' || actionType === 'SPLIT') && (
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-slate-300 mb-1.5">
                  Ngày CP Về (Dự Kiến)
                </label>
                <input
                  type="date"
                  value={settlementDate}
                  onChange={e => setSettlementDate(e.target.value)}
                  className="w-full bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-2xl px-4 py-3 text-sm font-bold text-gray-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
            )}
          </div>

          {error && (
            <div className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300 text-xs font-bold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" /> {error}
            </div>
          )}

          <div className="flex justify-end pt-1">
            <button
              type="submit"
              disabled={loading}
              className="w-full sm:w-auto bg-indigo-600 hover:bg-indigo-700 active:scale-[0.99] disabled:opacity-50 text-white font-extrabold px-8 py-3.5 rounded-2xl transition-all shadow-md shadow-indigo-600/20 text-sm cursor-pointer inline-flex items-center justify-center gap-2"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" /> Đang hạch toán...
                </>
              ) : (
                <>
                  <Zap className="w-4 h-4" /> Áp Dụng Sự Kiện Quyền
                </>
              )}
            </button>
          </div>
        </form>
      </div>

      {/* 3. LỊCH SỬ SỰ KIỆN QUYỀN ĐÃ ÁP DỤNG (CÓ HOÀN TÁC 1 CHẠM) */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl shadow-sm border border-gray-100 dark:border-slate-800 overflow-hidden">
        <div className="px-6 py-4 border-b border-gray-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h3 className="font-extrabold text-gray-900 dark:text-slate-100 text-sm sm:text-base flex items-center gap-2">
            <History className="w-4 h-4 text-indigo-500" /> Lịch Sử Sự Kiện Quyền Tự Động ({filteredActions.length})
          </h3>
          {corporateActions.length > 0 && (
            <TimeFilterBar
              preset={historyTf.preset}
              startDate={historyTf.startDate}
              endDate={historyTf.endDate}
              onSelectPreset={historyTf.selectPreset}
              onChangeDates={historyTf.updateCustomDates}
              onReset={historyTf.reset}
              compact
            />
          )}
        </div>

        {filteredActions.length === 0 ? (
          <div className="py-10 text-center text-gray-400 dark:text-slate-500">
            <SlidersHorizontal className="w-8 h-8 mx-auto mb-2 text-slate-300 dark:text-slate-600" />
            <p className="font-bold text-gray-700 dark:text-slate-300 text-sm">Chưa có sự kiện quyền nào được áp dụng</p>
            <p className="text-xs mt-1">Áp dụng cổ tức cổ phiếu, quyền mua ưu đãi hoặc chia tách ở biểu mẫu phía trên</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 dark:bg-slate-800/80 text-gray-500 dark:text-slate-400 text-xs uppercase tracking-wider border-b border-gray-100 dark:border-slate-800">
                <tr>
                  <th className="text-left px-5 py-3">Mã CP</th>
                  <th className="text-left px-4 py-3">Loại Quyền</th>
                  <th className="text-left px-4 py-3">Ngày GDKHQ</th>
                  <th className="text-right px-4 py-3">SL Hưởng Quyền</th>
                  <th className="text-right px-4 py-3">Cổ Phiếu Mới</th>
                  <th className="text-right px-4 py-3">Tác Động Tiền</th>
                  <th className="text-right px-5 py-3">Hoàn Tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-slate-800">
                {filteredActions.map(ca => {
                  const meta = ACTION_META[ca.actionType] || ACTION_META.STOCK_DIVIDEND;
                  return (
                    <tr key={ca.id} className="hover:bg-gray-50/80 dark:hover:bg-slate-800/40 transition-colors">
                      <td className="px-5 py-3.5">
                        <span className="inline-flex items-center px-2.5 py-1 rounded-xl text-xs font-extrabold bg-blue-100 text-blue-700 dark:bg-blue-900/60 dark:text-blue-300">
                          {ca.symbol}
                        </span>
                      </td>
                      <td className="px-4 py-3.5">
                        <span className={`inline-flex items-center gap-1 text-xs px-2.5 py-0.5 rounded-full font-bold ${meta.badgeClass}`}>
                          <meta.Icon className="w-3 h-3" /> {meta.shortLabel}
                        </span>
                        <div className="text-[11px] text-gray-400 dark:text-slate-500 mt-0.5">
                          {ca.actionType === 'CASH_DIVIDEND'
                            ? `${fmtMoney(ca.cashPerShare)}đ/cp · Thuế ${ca.taxPct}%`
                            : ca.actionType === 'RIGHTS_ISSUE'
                              ? `Tỷ lệ ${ca.ratioBase}:${ca.ratioReceive} · Giá ${fmtMoney(ca.issuePrice)}đ`
                              : ca.actionType === 'SPLIT'
                                ? `Tỷ lệ ${ca.ratioReceive}:${ca.ratioBase}`
                                : `Tỷ lệ ${ca.ratioBase}:${ca.ratioReceive}`}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-xs text-gray-600 dark:text-slate-300 whitespace-nowrap">
                        <div>{fmtDate(ca.exDate)}</div>
                        {ca.settlementDate && (
                          <div className="text-[10px] text-indigo-500">Về TK: {fmtDate(ca.settlementDate)}</div>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-right font-bold text-gray-700 dark:text-slate-300">
                        {ca.eligibleQty.toLocaleString()} cp
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        {ca.newShares > 0 ? (
                          <div>
                            <span className="font-extrabold text-indigo-600 dark:text-indigo-400">
                              +{ca.newShares.toLocaleString()} cp
                            </span>
                            {ca.fractionalShares > 0 && (
                              <div className="text-[10px] text-amber-600 dark:text-amber-400">
                                Lẻ {ca.fractionalShares} cp
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="text-gray-400">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-right font-extrabold">
                        {ca.netCashImpact !== 0 ? (
                          <span className={ca.netCashImpact > 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}>
                            {ca.netCashImpact > 0 ? '+' : ''}{fmtMoney(ca.netCashImpact)}đ
                          </span>
                        ) : (
                          <span className="text-gray-400 font-normal">0đ</span>
                        )}
                      </td>
                      <td className="px-5 py-3.5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleRevert(ca)}
                          disabled={deletingId === ca.id}
                          className="inline-flex items-center gap-1 text-rose-600 hover:text-rose-800 dark:text-rose-400 text-xs font-bold px-2.5 py-1.5 rounded-xl hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                          title="Hoàn tác sự kiện quyền này"
                        >
                          {deletingId === ca.id ? '...' : <><RotateCcw className="w-3.5 h-3.5" /> Hoàn tác</>}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
