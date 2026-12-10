import { useEffect, useMemo, useState } from 'react';
import Modal from '../common/Modal.jsx';
import TagSelector from '../common/TagSelector.jsx';
import { updateBuyOrder, updateSellOrder } from '../../utils/api.js';
import { DEFAULT_TAGS, DISCIPLINE_TAGS, fmtMoney, plColor } from '../../utils/format.js';

export default function EditOrderModal({ order, isOpen, onClose, onSaved }) {
  const isBuy = order?.type === 'BUY';
  const usedQty = isBuy && order
    ? Math.max(0, (Number(order.quantity) || 0) - (Number(order.remainingQty) ?? Number(order.quantity) ?? 0))
    : 0;
  const isLotLocked = isBuy && usedQty > 0;

  const [form, setForm] = useState({
    quantity: '',
    price: '',
    feePct: '0',
    taxPct: '0.1',
    date: '',
    note: '',
  });
  const [selectedTag, setSelectedTag] = useState('');
  const [selectedDiscipline, setSelectedDiscipline] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!order || !isOpen) return;
    setForm({
      quantity: String(order.quantity ?? ''),
      price: order.price != null ? String(Number(order.price) / 1000) : '',
      feePct: String(order.feePct ?? (isBuy ? 0 : 0.15)),
      taxPct: String(order.taxPct ?? 0.1),
      date: order.date ? String(order.date).slice(0, 10) : '',
      note: order.note || '',
    });

    const tags = Array.isArray(order.tags) ? order.tags : [];
    const disciplineLabels = new Set((DISCIPLINE_TAGS || []).map(d => (typeof d === 'string' ? d : d.label)));
    const foundDiscipline = tags.find(t => disciplineLabels.has(t)) || '';
    const foundStrategy = tags.find(t => t !== foundDiscipline) || '';
    setSelectedTag(foundStrategy);
    setSelectedDiscipline(foundDiscipline);
    setError('');
  }, [order, isOpen, isBuy]);

  const preview = useMemo(() => {
    if (!order) return null;
    const qty = isBuy ? (Number(form.quantity) || 0) : (Number(order.quantity) || 0);
    const prc = (Number(form.price) || 0) * 1000;
    const feePct = Number(form.feePct) || 0;
    const taxPct = Number(form.taxPct) || 0;

    if (isBuy) {
      const gross = qty * prc;
      const fee = Math.round(gross * (feePct / 100));
      const totalCost = Math.round(gross + fee);
      const costPerShare = qty > 0 ? Math.round((totalCost / qty) * 100) / 100 : 0;
      return { gross, fee, totalCost, costPerShare };
    }

    const gross = Math.round(qty * prc);
    const fee = Math.round(gross * (feePct / 100));
    const tax = Math.round(gross * (taxPct / 100));
    const netRevenue = Math.round(gross - fee - tax);
    const totalCost = Number(order.totalCost) || 0;
    const profitLoss = Math.round(netRevenue - totalCost);
    const profitLossPct = totalCost > 0 ? parseFloat(((profitLoss / totalCost) * 100).toFixed(2)) : 0;
    return { gross, fee, tax, netRevenue, totalCost, profitLoss, profitLossPct };
  }, [order, isBuy, form]);

  if (!isOpen || !order) return null;

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');

    const prcVnd = Number(form.price) * 1000;
    if (!prcVnd || prcVnd <= 0) {
      setError('Giá khớp phải lớn hơn 0.');
      return;
    }

    const tags = [selectedTag, selectedDiscipline].filter(Boolean);
    setSaving(true);
    try {
      if (isBuy) {
        const qtyNum = Number(form.quantity);
        if (!qtyNum || qtyNum <= 0) {
          setError('Số lượng phải lớn hơn 0.');
          setSaving(false);
          return;
        }
        if (qtyNum < usedQty) {
          setError(`Số lượng mới không thể nhỏ hơn ${usedQty.toLocaleString()} cp đã khớp bán.`);
          setSaving(false);
          return;
        }
        const payload = {
          quantity: qtyNum,
          date: form.date,
          note: form.note,
          tags,
        };
        if (!isLotLocked) {
          payload.price = prcVnd;
          payload.feePct = Number(form.feePct) || 0;
        }
        await updateBuyOrder(order.id, payload);
      } else {
        await updateSellOrder(order.id, {
          price: prcVnd,
          feePct: Number(form.feePct) || 0,
          taxPct: Number(form.taxPct) || 0,
          date: form.date,
          note: form.note,
          tags,
        });
      }

      if (onSaved) onSaved(order);
      onClose();
    } catch (err) {
      setError(err.message || 'Không thể cập nhật lệnh giao dịch.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Chỉnh Sửa Lệnh ${isBuy ? 'Mua' : 'Bán'} — ${order.symbol}`}
      icon={isBuy ? '🛒' : '💸'}
      size="lg"
    >
      <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-4 text-xs">
        {isLotLocked && (
          <div className="p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 text-amber-800 dark:text-amber-300 text-[11px] leading-relaxed">
            ⚠️ Lô mua này đã khớp bán <b>{usedQty.toLocaleString()} cp</b>. Để đảm bảo toàn vẹn sổ lãi/lỗ FIFO, bạn chỉ có thể sửa <b>Ngày</b>, <b>Ghi chú</b>, <b>Thẻ</b> hoặc tăng <b>Số lượng</b> (khóa sửa Giá &amp; Phí).
          </div>
        )}

        {!isBuy && (
          <div className="p-3 rounded-2xl bg-indigo-50/70 dark:bg-indigo-950/40 border border-indigo-200/80 dark:border-indigo-800/60 text-indigo-800 dark:text-indigo-300 text-[11px]">
            ℹ️ Khối lượng bán (<b>{order.quantity?.toLocaleString()} cp</b>) và lô vốn gốc (<b>{fmtMoney(order.totalCost)}đ</b>) được giữ nguyên. Bạn có thể cập nhật Giá bán, Phí môi giới, Thuế TNCN, Ngày, Ghi chú &amp; Thẻ.
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {isBuy && (
            <div>
              <label className="block font-bold text-gray-700 dark:text-slate-300 mb-1 uppercase text-[11px]">
                Khối lượng (cp)
              </label>
              <input
                type="number"
                min={Math.max(1, usedQty)}
                step="100"
                value={form.quantity}
                onChange={e => setForm(f => ({ ...f, quantity: e.target.value }))}
                className="w-full bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-sm font-bold text-gray-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          )}

          <div>
            <label className="block font-bold text-gray-700 dark:text-slate-300 mb-1 uppercase text-[11px]">
              {isBuy ? 'Giá mua (×1.000đ)' : 'Giá bán (×1.000đ)'}
            </label>
            <input
              type="number"
              step="any"
              min="0.001"
              disabled={isLotLocked}
              value={form.price}
              onChange={e => setForm(f => ({ ...f, price: e.target.value }))}
              className="w-full bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-sm font-bold text-gray-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:opacity-50"
            />
          </div>

          <div>
            <label className="block font-bold text-gray-700 dark:text-slate-300 mb-1 uppercase text-[11px]">
              Ngày giao dịch
            </label>
            <input
              type="date"
              value={form.date}
              onChange={e => setForm(f => ({ ...f, date: e.target.value }))}
              className="w-full bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-sm font-bold text-gray-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div>
            <label className="block font-bold text-gray-700 dark:text-slate-300 mb-1 uppercase text-[11px]">
              Phí môi giới (%)
            </label>
            <input
              type="number"
              step="0.01"
              min="0"
              max="10"
              disabled={isLotLocked}
              value={form.feePct}
              onChange={e => setForm(f => ({ ...f, feePct: e.target.value }))}
              className="w-full bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-sm font-bold text-gray-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:opacity-50"
            />
          </div>

          {!isBuy && (
            <div>
              <label className="block font-bold text-gray-700 dark:text-slate-300 mb-1 uppercase text-[11px]">
                Thuế TNCN bán (%)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                max="10"
                value={form.taxPct}
                onChange={e => setForm(f => ({ ...f, taxPct: e.target.value }))}
                className="w-full bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-sm font-bold text-gray-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>
          )}
        </div>

        {/* Ghi chú */}
        <div>
          <label className="block font-bold text-gray-700 dark:text-slate-300 mb-1 uppercase text-[11px]">
            Ghi chú giao dịch
          </label>
          <input
            type="text"
            value={form.note}
            onChange={e => setForm(f => ({ ...f, note: e.target.value }))}
            placeholder="Luận điểm mua/bán, điểm chốt lời..."
            className="w-full bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-xs font-medium text-gray-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>

        {/* Chọn Thẻ chiến lược & Kỷ luật */}
        <div className="space-y-2.5">
          <TagSelector
            label="Chiến lược"
            tags={DEFAULT_TAGS}
            selected={selectedTag}
            onSelect={setSelectedTag}
          />
          <TagSelector
            label="Kỷ luật"
            tags={DISCIPLINE_TAGS}
            selected={selectedDiscipline}
            onSelect={setSelectedDiscipline}
          />
        </div>

        {/* Xem trước tính toán lại */}
        {preview && (
          <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700 space-y-1.5">
            <div className="text-[11px] font-bold uppercase text-slate-500 dark:text-slate-400">
              Xem trước sau khi lưu
            </div>
            {isBuy ? (
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span>Tổng vốn mua: <b className="text-slate-900 dark:text-white">{fmtMoney(preview.totalCost)}đ</b></span>
                <span>Phí: <b>{fmtMoney(preview.fee)}đ</b></span>
                <span>Giá vốn/cp: <b className="text-indigo-600 dark:text-indigo-400">{fmtMoney(preview.costPerShare)}đ</b></span>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span>Thực nhận: <b className="text-indigo-600 dark:text-indigo-400">{fmtMoney(preview.netRevenue)}đ</b></span>
                <span>Phí + Thuế: <b className="text-rose-500">-{fmtMoney(preview.fee + preview.tax)}đ</b></span>
                <span>
                  Lãi/Lỗ chốt:{' '}
                  <b className={plColor(preview.profitLoss)}>
                    {preview.profitLoss >= 0 ? '+' : ''}{fmtMoney(preview.profitLoss)}đ ({preview.profitLossPct >= 0 ? '+' : ''}{preview.profitLossPct}%)
                  </b>
                </span>
              </div>
            )}
          </div>
        )}

        {error && (
          <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 font-semibold">
            ❌ {error}
          </div>
        )}

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-gray-100 dark:border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs font-bold bg-gray-100 dark:bg-slate-800 text-gray-600 dark:text-slate-300 hover:bg-gray-200 dark:hover:bg-slate-700 cursor-pointer"
          >
            Hủy
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs disabled:opacity-50 cursor-pointer"
          >
            {saving ? 'Đang lưu...' : '💾 Lưu Thay Đổi'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
