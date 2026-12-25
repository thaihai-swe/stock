import { useMemo, useState } from 'react';
import { Banknote, Coins, Plus, Trash2 } from 'lucide-react';
import { Badge, Card, EmptyState, Metric } from '../shared/ui/index.js';
import { addDividend, deleteDividend } from '../utils/api.js';
import { fmtDate, fmtMoney, getTodayDate } from '../utils/format.js';
import { DIVIDEND_CASH_TAX_PCT } from '../utils/constants.js';
import { useToast } from '../context/ToastContext.jsx';

export default function ManualDividendsV2Panel({
  dividends = [],
  portfolio = [],
  onSuccess,
}) {
  const { showToast } = useToast();
  const [showForm, setShowForm] = useState(false);
  const [type, setType] = useState('CASH');
  const [symbol, setSymbol] = useState('');
  const [date, setDate] = useState(getTodayDate());
  const [quantity, setQuantity] = useState('');
  const [amountPerShare, setAmountPerShare] = useState('');
  const [taxPct, setTaxPct] = useState(String(DIVIDEND_CASH_TAX_PCT));
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [error, setError] = useState('');

  const stats = useMemo(() => {
    let totalCashNet = 0;
    let totalStockBonus = 0;
    for (const d of dividends) {
      if (d.type === 'CASH') totalCashNet += Number(d.netAmount || 0);
      if (d.type === 'STOCK') totalStockBonus += Number(d.quantity || 0);
    }
    return { totalCashNet, totalStockBonus, count: dividends.length };
  }, [dividends]);

  const sortedDividends = useMemo(
    () => [...dividends].sort((a, b) => String(b.date || '').localeCompare(String(a.date || ''))),
    [dividends]
  );

  const previewNet = useMemo(() => {
    if (type !== 'CASH') return 0;
    const qty = parseInt(quantity, 10) || 0;
    const amt = parseFloat(amountPerShare) || 0;
    const tax = parseFloat(taxPct) || 0;
    const gross = qty * amt;
    return gross - Math.round(gross * (tax / 100));
  }, [type, quantity, amountPerShare, taxPct]);

  const handleSelectSymbol = (sym) => {
    const upper = sym.toUpperCase();
    setSymbol(upper);
    const held = portfolio.find(p => p.symbol === upper);
    if (held && held.totalQty > 0 && type === 'CASH') {
      setQuantity(String(held.totalQty));
    }
  };

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    const cleanSym = symbol.trim().toUpperCase();
    const qty = parseInt(quantity, 10);
    if (!cleanSym) return setError('Vui lòng nhập mã cổ phiếu.');
    if (!qty || qty <= 0) return setError('Số lượng phải lớn hơn 0.');
    if (type === 'CASH' && (!parseFloat(amountPerShare) || parseFloat(amountPerShare) <= 0)) {
      return setError('Tiền cổ tức / cổ phiếu phải lớn hơn 0.');
    }

    setSaving(true);
    try {
      await addDividend({
        symbol: cleanSym,
        date,
        type,
        quantity: qty,
        amountPerShare: type === 'CASH' ? parseFloat(amountPerShare) : 0,
        taxPct: type === 'CASH' ? parseFloat(taxPct) || 0 : 0,
        note: note.trim(),
      });
      showToast(`Đã ghi nhận cổ tức ${cleanSym}`, 'success');
      setSymbol('');
      setQuantity('');
      setAmountPerShare('');
      setNote('');
      setShowForm(false);
      if (onSuccess) onSuccess();
    } catch (err) {
      setError(err?.message || 'Không thể lưu bản ghi cổ tức.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(item) {
    if (!window.confirm(`Xóa bản ghi cổ tức ${item.symbol} (${fmtDate(item.date)})?`)) return;
    setDeletingId(item.id);
    try {
      await deleteDividend(item.id);
      showToast(`Đã xóa cổ tức ${item.symbol}`, 'success');
      if (onSuccess) onSuccess();
    } catch (err) {
      showToast(err?.message || 'Lỗi khi xóa cổ tức', 'error');
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="space-y-4">
      {/* 3 KPI Cổ Tức */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <Metric
          label="Tổng Cổ Tức Tiền Mặt (Thực Nhận)"
          value={`${fmtMoney(Math.round(stats.totalCashNet))}đ`}
          delta="Đã trừ thuế TNCN 5%"
          deltaTone="positive"
          icon={Banknote}
        />
        <Metric
          label="Tổng Cổ Phiếu Thưởng / Cổ Tức"
          value={`${stats.totalStockBonus.toLocaleString()} cp`}
          subtext="Ghi nhận trong bảng dividends"
          icon={Coins}
        />
        <Metric
          label="Tổng Số Bản Ghi Cổ Tức"
          value={String(stats.count)}
          subtext="Bao gồm bản ghi cũ & từ Quyền tự động"
        />
      </div>

      {/* Card Danh Sách & Form Nhập Nhanh */}
      <Card
        title="Sổ Cổ Tức Thủ Công & Bản Ghi Cũ"
        subtitle="Xem, thêm nhanh hoặc xóa trực tiếp các bản ghi trong bảng cổ tức (dividends)"
        icon={Banknote}
        action={
          <button
            type="button"
            onClick={() => setShowForm(p => !p)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{showForm ? 'Đóng form' : 'Thêm cổ tức nhanh'}</span>
          </button>
        }
        bodyClassName="p-0"
      >
        {showForm && (
          <form
            onSubmit={handleSubmit}
            className="p-4 border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/30 space-y-3"
          >
            <div className="flex items-center gap-2 flex-wrap">
              <div className="inline-flex p-0.5 rounded-xl bg-slate-200/70 dark:bg-slate-800 text-xs font-bold">
                <button
                  type="button"
                  onClick={() => setType('CASH')}
                  className={`px-3 py-1 rounded-lg cursor-pointer ${
                    type === 'CASH' ? 'bg-white dark:bg-slate-700 text-emerald-600 dark:text-emerald-400' : 'text-slate-500'
                  }`}
                >
                  Tiền mặt
                </button>
                <button
                  type="button"
                  onClick={() => setType('STOCK')}
                  className={`px-3 py-1 rounded-lg cursor-pointer ${
                    type === 'STOCK' ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-400' : 'text-slate-500'
                  }`}
                >
                  Cổ phiếu
                </button>
              </div>
              {portfolio.length > 0 && (
                <div className="flex items-center gap-1 flex-wrap">
                  <span className="text-[11px] text-slate-400">Nhanh:</span>
                  {portfolio.slice(0, 6).map(p => (
                    <button
                      key={p.symbol}
                      type="button"
                      onClick={() => handleSelectSymbol(p.symbol)}
                      className="px-2 py-0.5 rounded-lg text-[11px] font-bold bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-indigo-400 cursor-pointer"
                    >
                      {p.symbol}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-xs">
              <input
                value={symbol}
                onChange={e => setSymbol(e.target.value.toUpperCase())}
                placeholder="Mã CP (VD: FPT)"
                className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-bold uppercase"
              />
              <input
                type="date"
                value={date}
                onChange={e => setDate(e.target.value)}
                className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
              />
              <input
                type="number"
                value={quantity}
                onChange={e => setQuantity(e.target.value)}
                placeholder={type === 'CASH' ? 'SL CP hưởng quyền' : 'SL CP nhận thêm'}
                className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
              />
              {type === 'CASH' ? (
                <>
                  <input
                    type="number"
                    value={amountPerShare}
                    onChange={e => setAmountPerShare(e.target.value)}
                    placeholder="VNĐ / cổ phiếu"
                    className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                  />
                  <input
                    type="number"
                    value={taxPct}
                    onChange={e => setTaxPct(e.target.value)}
                    placeholder="Thuế %"
                    className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                  />
                </>
              ) : (
                <input
                  value={note}
                  onChange={e => setNote(e.target.value)}
                  placeholder="Ghi chú (tùy chọn)"
                  className="col-span-2 px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                />
              )}
            </div>

            {type === 'CASH' && (
              <div className="flex items-center justify-between gap-2 flex-wrap text-xs">
                <input
                  value={note}
                  onChange={e => setNote(e.target.value)}
                  placeholder="Ghi chú (VD: Cổ tức đợt 1/2026)..."
                  className="flex-1 min-w-[200px] px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                />
                {previewNet > 0 && (
                  <span className="font-bold text-emerald-600 dark:text-emerald-400">
                    Thực nhận dự kiến: +{fmtMoney(previewNet)}đ
                  </span>
                )}
              </div>
            )}

            {error && <p className="text-xs font-semibold text-rose-500">{error}</p>}

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
              >
                {saving ? 'Đang lưu...' : 'Lưu cổ tức'}
              </button>
            </div>
          </form>
        )}

        {sortedDividends.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={Banknote}
              title="Chưa có bản ghi cổ tức nào"
              description="Các bản ghi cổ tức tiền mặt / cổ phiếu thưởng sẽ hiển thị tại đây để bạn theo dõi và quản lý."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-500 dark:text-slate-400 uppercase text-[10px] font-bold border-b border-slate-100 dark:border-slate-800">
                <tr>
                  <th className="text-left px-4 py-3">Ngày</th>
                  <th className="text-left px-3 py-3">Mã CP</th>
                  <th className="text-left px-3 py-3">Loại</th>
                  <th className="text-right px-3 py-3">Số lượng</th>
                  <th className="text-right px-3 py-3">Đơn giá / CP</th>
                  <th className="text-right px-3 py-3">Thực nhận</th>
                  <th className="text-left px-3 py-3">Ghi chú</th>
                  <th className="text-right px-4 py-3">Xóa</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {sortedDividends.map(d => (
                  <tr key={d.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-2.5 text-slate-500 whitespace-nowrap">{fmtDate(d.date)}</td>
                    <td className="px-3 py-2.5 font-extrabold text-indigo-600 dark:text-indigo-400">{d.symbol}</td>
                    <td className="px-3 py-2.5">
                      <Badge tone={d.type === 'CASH' ? 'positive' : 'info'}>
                        {d.type === 'CASH' ? 'Tiền mặt' : 'Cổ phiếu'}
                      </Badge>
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums font-semibold">
                      {Number(d.quantity || 0).toLocaleString()}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-slate-500 whitespace-nowrap">
                      {d.type === 'CASH' && d.amountPerShare ? `${fmtMoney(d.amountPerShare)}đ` : '—'}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums font-bold text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                      {d.type === 'CASH'
                        ? `+${fmtMoney(Math.round(d.netAmount || 0))}đ`
                        : `+${Number(d.quantity || 0).toLocaleString()} cp`}
                    </td>
                    <td className="px-3 py-2.5 text-slate-500 dark:text-slate-400 max-w-[200px] truncate" title={d.note || ''}>
                      {d.note || '—'}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <button
                        type="button"
                        disabled={deletingId === d.id}
                        onClick={() => handleDelete(d)}
                        title="Xóa bản ghi cổ tức"
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 disabled:opacity-40 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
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
  );
}
