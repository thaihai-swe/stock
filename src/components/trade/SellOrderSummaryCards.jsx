import { fmtDate, fmtMoney, plBg, plColor } from '../../utils/format.js';

export function SellLivePreviewCard({
  costPreview,
  form,
  onFillBreakEven,
}) {
  if (!costPreview) return null;

  if (costPreview.sellPrice) {
    const isProfit = costPreview.estPL >= 0;
    const methodLabel =
      form.matchMethod === 'highest'
        ? 'Giá vốn cao nhất'
        : form.matchMethod === 'fifo'
        ? 'FIFO Mua trước'
        : form.matchMethod === 'average'
        ? 'Giá vốn trung bình'
        : 'Giá vốn thấp nhất';

    return (
      <div
        className={`p-4 sm:p-5 rounded-3xl border-2 transition-all shadow-sm ${
          isProfit
            ? 'bg-emerald-50/90 dark:bg-emerald-950/40 border-emerald-500/60 text-emerald-950 dark:text-emerald-100 ring-4 ring-emerald-500/10'
            : 'bg-rose-50/90 dark:bg-rose-950/40 border-rose-500/60 text-rose-950 dark:text-rose-100 ring-4 ring-rose-500/10'
        }`}
      >
        <div className="flex items-center justify-between pb-3 border-b border-current/15">
          <div className="flex items-center gap-2">
            <span className="text-xl sm:text-2xl">{isProfit ? '🎉' : '📉'}</span>
            <div>
              <span className="text-xs sm:text-sm font-black uppercase tracking-wider block">
                {isProfit ? 'Dự Kiến Chốt Lời Thành Công' : 'Dự Kiến Cắt Lỗ Bảo Toàn Vốn'}
              </span>
              <span className="text-[11px] opacity-75">Khớp theo {methodLabel}</span>
            </div>
          </div>
          <span
            className={`text-xs sm:text-sm font-black px-3 py-1 rounded-full ${
              isProfit ? 'bg-emerald-600 text-white shadow-xs' : 'bg-rose-600 text-white shadow-xs'
            }`}
          >
            {costPreview.estPLPct >= 0 ? '+' : ''}{costPreview.estPLPct}%
          </span>
        </div>

        <div className="py-3 sm:py-4 text-center">
          <span className="text-[11px] sm:text-xs opacity-75 font-semibold block mb-0.5">
            Lãi / Lỗ Ròng Dự Kiến (Đã trừ phí {costPreview.feePercent}% + thuế {costPreview.taxPercent}%):
          </span>
          <span
            className={`text-2xl sm:text-4xl font-black tracking-tight ${
              isProfit ? 'text-emerald-700 dark:text-emerald-300' : 'text-rose-700 dark:text-rose-300'
            }`}
          >
            {isProfit ? '+' : ''}{fmtMoney(costPreview.estPL)}{' '}
            <span className="text-base sm:text-xl font-bold">đồng</span>
          </span>
        </div>

        <div className="grid grid-cols-3 gap-2 pt-3 border-t border-current/15 text-center">
          <div className="bg-white/70 dark:bg-slate-800/70 p-2 sm:p-2.5 rounded-2xl border border-current/10">
            <span className="text-[10px] sm:text-[11px] opacity-75 block font-medium">Tiền Thực Nhận</span>
            <span className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-slate-100 mt-0.5 block truncate">
              {fmtMoney(costPreview.netRevenue)}đ
            </span>
          </div>
          <div className="bg-white/70 dark:bg-slate-800/70 p-2 sm:p-2.5 rounded-2xl border border-current/10">
            <span className="text-[10px] sm:text-[11px] opacity-75 block font-medium">Vốn Gốc Khớp</span>
            <span className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-slate-100 mt-0.5 block truncate">
              {fmtMoney(costPreview.totalCost)}đ
            </span>
          </div>
          <div className="bg-white/70 dark:bg-slate-800/70 p-2 sm:p-2.5 rounded-2xl border border-current/10">
            <span className="text-[10px] sm:text-[11px] opacity-75 block font-medium">Chênh Lệch / CP</span>
            <span
              className={`text-xs sm:text-sm font-extrabold mt-0.5 block truncate ${
                costPreview.diffPerShare >= 0 ? 'text-emerald-700 dark:text-emerald-300' : 'text-rose-700 dark:text-rose-300'
              }`}
            >
              {costPreview.diffPerShare >= 0 ? '+' : ''}{fmtMoney(costPreview.diffPerShare)}đ
            </span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="p-3.5 sm:p-4 rounded-2xl bg-indigo-50/80 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800/80 text-indigo-900 dark:text-indigo-200 flex items-center justify-between gap-3 text-xs">
      <div className="flex items-center gap-2.5 min-w-0">
        <span className="text-lg shrink-0">💡</span>
        <div className="truncate">
          <span className="font-extrabold block">
            Đã chọn {Number(form.quantity).toLocaleString()} cp {form.symbol}
          </span>
          <span className="text-indigo-600/80 dark:text-indigo-300/80 text-[11px] block mt-0.5">
            Giá vốn TB: <b>{fmtMoney(costPreview.avgCost)}đ</b> · Nhập giá bán để xem Lãi/Lỗ ngay
          </span>
        </div>
      </div>
      <button
        type="button"
        onClick={onFillBreakEven}
        className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-[11px] font-bold shrink-0 cursor-pointer shadow-xs transition-colors"
        title="Lấy giá bán để hòa vốn sau khi trừ phí và thuế giao dịch"
      >
        Lấy Giá Hòa Vốn
      </button>
    </div>
  );
}

export function SellOrderReceiptCard({ result }) {
  if (!result) return null;
  const isProfit = result.profitLoss >= 0;

  return (
    <div
      className={`rounded-3xl shadow-sm border p-5 sm:p-7 space-y-4 transition-all animate-fadeIn ${
        isProfit
          ? 'bg-emerald-50/80 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800'
          : 'bg-rose-50/80 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800'
      }`}
    >
      <div className="flex items-center justify-between border-b border-gray-200/60 dark:border-slate-700/60 pb-3">
        <div>
          <h3
            className={`font-extrabold text-base sm:text-lg ${
              isProfit ? 'text-emerald-700 dark:text-emerald-300' : 'text-rose-600 dark:text-rose-400'
            }`}
          >
            {isProfit ? '🎉 Giao Dịch Bán Có Lãi!' : '📉 Giao Dịch Bán Cắt Lỗ'}
          </h3>
          <p className="text-xs text-gray-500 dark:text-slate-400 mt-0.5">
            Đã ghi nhận vào lịch sử giao dịch và cập nhật số dư
          </p>
        </div>
        <span className={`text-xs px-3 py-1 rounded-full font-extrabold ${plBg(result.profitLoss)}`}>
          {result.profitLossPct >= 0 ? '+' : ''}{result.profitLossPct}%
        </span>
      </div>

      <div className="grid grid-cols-2 gap-3 text-xs sm:text-sm">
        <div className="bg-white dark:bg-slate-800 rounded-2xl p-3 border border-gray-100 dark:border-slate-700">
          <span className="text-gray-500 dark:text-slate-400 text-xs block">💵 Giá bán thực nhận</span>
          <span className="text-base sm:text-lg font-extrabold text-gray-900 dark:text-slate-100 mt-0.5 block">
            {fmtMoney(result.netPrice || result.totalRevenue / result.quantity)}đ / cp
          </span>
          <span className="text-[11px] text-gray-400 dark:text-slate-500 mt-1 block">
            Giá khớp: {fmtMoney(result.price)}đ (Phí {result.feePct}%{result.taxPct ? ` + Thuế ${result.taxPct}%` : ''})
          </span>
        </div>

        <div className="bg-white dark:bg-slate-800 rounded-2xl p-3 border border-amber-200 dark:border-amber-900/60">
          <span className="text-amber-800 dark:text-amber-300 text-xs block">🏷️ Giá vốn gốc TB</span>
          <span className="text-base sm:text-lg font-extrabold text-amber-900 dark:text-amber-200 mt-0.5 block">
            {fmtMoney(result.totalCost / result.quantity)}đ / cp
          </span>
          <span className="text-[11px] text-gray-400 dark:text-slate-500 mt-1 block">
            Tổng vốn gốc: {fmtMoney(result.totalCost)}đ
          </span>
        </div>
      </div>

      <div className="bg-white dark:bg-slate-800 rounded-2xl p-4 border border-gray-100 dark:border-slate-700 space-y-2 text-xs">
        <div className="flex justify-between items-center">
          <span className="text-gray-500 dark:text-slate-400">Khớp mã / Số lượng:</span>
          <span className="font-extrabold text-gray-800 dark:text-slate-100">
            {result.symbol} × {result.quantity.toLocaleString()} cp
          </span>
        </div>
        <div className="flex justify-between items-center">
          <span className="text-gray-500 dark:text-slate-400">Phí môi giới bán ({result.feePct}%):</span>
          <span className="text-gray-700 dark:text-slate-300">-{fmtMoney(result.fee || 0)}đ</span>
        </div>
        {(result.tax || 0) > 0 && (
          <div className="flex justify-between items-center">
            <span className="text-gray-500 dark:text-slate-400">Thuế TNCN bán ({result.taxPct ?? 0.1}%):</span>
            <span className="text-gray-700 dark:text-slate-300">-{fmtMoney(result.tax || 0)}đ</span>
          </div>
        )}
        <div className="flex justify-between items-center">
          <span className="text-gray-500 dark:text-slate-400">Tiền thực nhận vào tài khoản:</span>
          <span className="font-extrabold text-indigo-700 dark:text-indigo-300">
            {fmtMoney(result.totalRevenue)}đ
          </span>
        </div>
        <div className="pt-2 border-t border-gray-100 dark:border-slate-700 flex justify-between items-center">
          <span className="font-extrabold text-gray-800 dark:text-slate-200">Lãi / Lỗ thực hiện ròng:</span>
          <span className={`text-base sm:text-xl font-extrabold ${plColor(result.profitLoss)}`}>
            {isProfit ? '+' : ''}{fmtMoney(result.profitLoss)}đ
            <span className="text-xs sm:text-sm ml-1.5 font-bold">
              ({result.profitLossPct >= 0 ? '+' : ''}{result.profitLossPct}%)
            </span>
          </span>
        </div>
      </div>

      {result.matchedLots && result.matchedLots.length > 0 && (
        <div className="space-y-1.5">
          <span className="text-[11px] font-bold uppercase tracking-wider text-gray-600 dark:text-slate-400 block">
            📋 Danh sách {result.matchedLots.length} lô mua gốc đã khớp:
          </span>
          <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
            {result.matchedLots.map((m, i) => {
              const lotUnitCost = m.unitCost || m.buyPrice;
              return (
                <div
                  key={i}
                  className="flex justify-between items-center text-xs bg-white dark:bg-slate-800 rounded-xl p-2.5 border border-gray-100 dark:border-slate-700"
                >
                  <div>
                    <span className="font-bold text-gray-800 dark:text-slate-100">
                      Lô {i + 1}: {m.quantityUsed.toLocaleString()} cp
                    </span>
                    {m.buyDate && (
                      <span className="text-gray-400 dark:text-slate-500 text-[11px] ml-2">
                        (Ngày: {fmtDate(m.buyDate)})
                      </span>
                    )}
                  </div>
                  <div className="text-right">
                    <span className="font-bold text-amber-800 dark:text-amber-300">
                      Giá vốn: {fmtMoney(lotUnitCost)}đ
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
