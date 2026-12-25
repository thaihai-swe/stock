import { ArrowUpRight, LayoutGrid, Search, ShoppingCart, SlidersHorizontal, Table2, TrendingDown, TrendingUp, X } from 'lucide-react';
import { TimeFilterBar } from '../../shared/ui/index.js';
import { TIMEFRAME_IDS } from '../../utils/constants.js';

export default function HistoryFilterToolbar({
  allTxCount = 0,
  onOpenStockPerformance = null,
  tab = 'all',
  setTab,
  pnlFilter = 'all',
  setPnlFilter,
  textSearch = '',
  setTextSearch,
  symbolFilter = '',
  setSymbolFilter,
  uniqueSymbols = [],
  tagFilter = '',
  setTagFilter,
  uniqueTags = [],
  timePreset = TIMEFRAME_IDS.ALL,
  setTimePreset,
  handleSelectTimePreset,
  startDate = '',
  setStartDate,
  endDate = '',
  setEndDate,
  handleResetFilters,
  hasFilterActive = false,
  activeFilterCount = 0,
  mobileViewMode = 'card',
  setMobileViewMode,
  showAdvancedFilters = false,
  setShowAdvancedFilters,
}) {
  return (
    <div className="card-base rounded-2xl p-4 sm:p-5 space-y-3.5">
      {/* HÀNG 1: TIÊU ĐỀ SỔ LỆNH FIFO + LỐI TẮT HIỆU QUẢ TỪNG MÃ + VIEW SWITCHER */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
        <div className="flex items-center gap-2.5 flex-wrap">
          <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
            Nhật Ký Từng Lệnh FIFO
          </h3>
          <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200/60 dark:border-indigo-800">
            {allTxCount} lệnh
          </span>
          {onOpenStockPerformance && (
            <button
              type="button"
              onClick={onOpenStockPerformance}
              className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
            >
              Xem Hiệu quả từng mã →
            </button>
          )}
        </div>

        {/* Nút chuyển Thẻ / Bảng cho cả Mobile và Desktop */}
        <div className="inline-flex items-center p-0.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700 text-xs font-semibold self-end sm:self-auto">
          <button
            type="button"
            onClick={() => setMobileViewMode('card')}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg transition-colors cursor-pointer ${
              mobileViewMode === 'card'
                ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-300 shadow-2xs'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5" /> Thẻ
          </button>
          <button
            type="button"
            onClick={() => setMobileViewMode('table')}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg transition-colors cursor-pointer ${
              mobileViewMode === 'table'
                ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-300 shadow-2xs'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <Table2 className="w-3.5 h-3.5" /> Bảng
          </button>
        </div>
      </div>

      {/* CÁC HÀNG LỌC LỆNH */}
      {(
        <div className="space-y-3">
          {/* HÀNG 2: TÌM KIẾM NHANH + LOẠI LỆNH (MUA/BÁN) + NÚT MỞ BỘ LỌC NÂNG CAO */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            {/* Ô tìm kiếm tức thì */}
            <div className="relative flex-1 min-w-[180px] sm:min-w-[240px]">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={textSearch}
                onChange={e => setTextSearch(e.target.value)}
                placeholder="Tìm mã CP, ghi chú, thẻ tag..."
                className="input-base text-xs font-semibold pl-8 pr-8"
              />
              {textSearch && (
                <button
                  type="button"
                  onClick={() => setTextSearch('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Segmented Loại Lệnh V2 */}
            <div className="inline-flex items-center p-0.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700 text-xs font-semibold shrink-0">
              <button
                type="button"
                onClick={() => setTab('all')}
                className={`px-2.5 py-1.5 rounded-lg transition-colors cursor-pointer ${
                  tab === 'all' ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-300 shadow-2xs' : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                Tất cả
              </button>
              <button
                type="button"
                onClick={() => setTab('buy')}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg transition-colors cursor-pointer ${
                  tab === 'buy' ? 'bg-emerald-600 text-white shadow-2xs' : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                <ShoppingCart className="w-3 h-3" /> Mua vào
              </button>
              <button
                type="button"
                onClick={() => setTab('sell')}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg transition-colors cursor-pointer ${
                  tab === 'sell' ? 'bg-rose-600 text-white shadow-2xs' : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                <ArrowUpRight className="w-3 h-3" /> Bán ra
              </button>
            </div>

            {/* Nút bật/tắt Bộ Lọc Nâng Cao */}
            <button
              type="button"
              onClick={() => setShowAdvancedFilters(!showAdvancedFilters)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold border inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer shrink-0 ${
                showAdvancedFilters || activeFilterCount > 0
                  ? 'bg-indigo-50 dark:bg-indigo-950/60 border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300'
                  : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Bộ Lọc</span>
              {activeFilterCount > 0 && (
                <span className="w-4 h-4 rounded-full bg-indigo-600 text-white text-[10px] flex items-center justify-center font-bold">
                  {activeFilterCount}
                </span>
              )}
            </button>
          </div>

          {/* HÀNG 3: CHIP LỌC P&L + PRESET CHU KỲ THỜI GIAN 1-CHẠM + NÚT RESET */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1 text-xs">
            <div className="flex items-center gap-2 flex-wrap">
              {/* Lọc P&L cho Lệnh Bán */}
              {tab !== 'buy' && (
                <div className="flex items-center bg-slate-100 dark:bg-slate-800 p-0.5 rounded-xl text-xs border border-slate-200/70 dark:border-slate-700">
                  <button
                    type="button"
                    onClick={() => setPnlFilter('all')}
                    className={`px-2.5 py-1 rounded-lg font-bold transition-colors cursor-pointer ${
                      pnlFilter === 'all'
                        ? 'bg-white dark:bg-slate-700 text-slate-800 dark:text-slate-200 shadow-2xs'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    Tất cả P&amp;L
                  </button>
                  <button
                    type="button"
                    onClick={() => setPnlFilter('profit')}
                    className={`px-2.5 py-1 rounded-lg font-bold transition-colors cursor-pointer inline-flex items-center gap-1 ${
                      pnlFilter === 'profit'
                        ? 'bg-emerald-600 text-white shadow-2xs'
                        : 'text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40'
                    }`}
                  >
                    <TrendingUp className="w-3 h-3" /> Lãi
                  </button>
                  <button
                    type="button"
                    onClick={() => setPnlFilter('loss')}
                    className={`px-2.5 py-1 rounded-lg font-bold transition-colors cursor-pointer inline-flex items-center gap-1 ${
                      pnlFilter === 'loss'
                        ? 'bg-rose-600 text-white shadow-2xs'
                        : 'text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40'
                    }`}
                  >
                    <TrendingDown className="w-3 h-3" /> Lỗ
                  </button>
                </div>
              )}

              {/* Presets Chu Kỳ Thời Gian & Khoảng Ngày Dùng Chung (V2) */}
              <TimeFilterBar
                preset={timePreset}
                startDate={startDate}
                endDate={endDate}
                onSelectPreset={handleSelectTimePreset}
                onChangeDates={(s, e) => {
                  if (setTimePreset) setTimePreset(TIMEFRAME_IDS.CUSTOM);
                  if (setStartDate) setStartDate(s);
                  if (setEndDate) setEndDate(e);
                }}
                compact
              />
            </div>

            {/* Nút đặt lại bộ lọc */}
            {hasFilterActive && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline px-2 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 transition-colors cursor-pointer ml-auto border border-indigo-200/60 dark:border-indigo-900/40"
              >
                ✕ Đặt lại bộ lọc
              </button>
            )}
          </div>

          {/* HÀNG 4: DRAWER BỘ LỌC NÂNG CAO (MÃ CP, THẺ TAG) */}
          {showAdvancedFilters && (
            <div className="card-nested p-3.5 space-y-3 animate-in fade-in duration-200">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                {/* Lọc theo mã cổ phiếu */}
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1">
                    Mã Cổ Phiếu:
                  </label>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={symbolFilter}
                      onChange={e => setSymbolFilter(e.target.value.toUpperCase())}
                      placeholder="VD: HPG..."
                      className="input-base font-bold uppercase"
                    />
                    {uniqueSymbols.length > 0 && (
                      <select
                        value={symbolFilter}
                        onChange={e => setSymbolFilter(e.target.value)}
                        className="select-base text-xs font-bold"
                      >
                        <option value="">Tất cả mã</option>
                        {uniqueSymbols.map(sym => (
                          <option key={sym} value={sym}>{sym}</option>
                        ))}
                      </select>
                    )}
                  </div>
                </div>

                {/* Lọc theo Thẻ / Tag Kỷ Luật */}
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1">
                    Thẻ Kỷ Luật:
                  </label>
                  <select
                    value={tagFilter}
                    onChange={e => setTagFilter(e.target.value)}
                    className="select-base text-xs font-medium"
                  >
                    <option value="">-- Tất cả thẻ tag --</option>
                    {uniqueTags.map(tag => (
                      <option key={tag} value={tag}>#{tag}</option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
