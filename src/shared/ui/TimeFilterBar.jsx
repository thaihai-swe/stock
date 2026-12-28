import { useCallback, useState } from 'react';
import { Calendar, X } from 'lucide-react';
import { calculateDateRange, TIMEFRAME_IDS } from '../../utils/constants.js';

export const DEFAULT_TIME_PRESETS = [
  { id: TIMEFRAME_IDS.ALL, label: 'Toàn bộ' },
  { id: TIMEFRAME_IDS.YTD, label: 'YTD' },
  { id: TIMEFRAME_IDS.ONE_MONTH, label: '1T' },
  { id: TIMEFRAME_IDS.THREE_MONTHS, label: '3T' },
  { id: TIMEFRAME_IDS.SIX_MONTHS, label: '6T' },
  { id: TIMEFRAME_IDS.ONE_YEAR, label: '1N' },
  { id: TIMEFRAME_IDS.CUSTOM, label: 'Tuỳ chọn' },
];

/**
 * Chuẩn hoá ngày YYYY-MM-DD và lọc mảng theo [startDate, endDate].
 */
export function filterByDateRange(items = [], startDate = '', endDate = '', getDate = (x) => x?.date || x?.createdAt) {
  if (!startDate && !endDate) return items;
  return items.filter(item => {
    const raw = getDate(item);
    if (!raw) return false;
    const ds = String(raw).trim().slice(0, 10);
    if (startDate && ds < startDate) return false;
    if (endDate && ds > endDate) return false;
    return true;
  });
}

/**
 * Hook quản lý state bộ lọc thời gian dùng chung cho toàn ứng dụng.
 */
export function useTimeRangeFilter(initialPreset = TIMEFRAME_IDS.ALL) {
  const initialRange = calculateDateRange(initialPreset);
  const [preset, setPreset] = useState(initialRange.preset);
  const [startDate, setStartDate] = useState(initialRange.startDate || '');
  const [endDate, setEndDate] = useState(initialRange.endDate || '');
  const [label, setLabel] = useState(initialRange.label || 'Toàn Thời Gian');

  const selectPreset = useCallback((nextPreset) => {
    if (nextPreset === TIMEFRAME_IDS.CUSTOM) {
      setPreset(TIMEFRAME_IDS.CUSTOM);
      setLabel('Tuỳ chọn ngày');
      return;
    }
    const res = calculateDateRange(nextPreset);
    setPreset(res.preset);
    setStartDate(res.startDate || '');
    setEndDate(res.endDate || '');
    setLabel(res.label || 'Toàn Thời Gian');
  }, []);

  const updateCustomDates = useCallback((nextStart, nextEnd) => {
    setPreset(TIMEFRAME_IDS.CUSTOM);
    setStartDate(nextStart);
    setEndDate(nextEnd);
    setLabel(
      nextStart || nextEnd
        ? `${nextStart || '...'} → ${nextEnd || '...'}`
        : 'Tuỳ chọn ngày'
    );
  }, []);

  const reset = useCallback(() => {
    selectPreset(TIMEFRAME_IDS.ALL);
  }, [selectPreset]);

  return {
    preset,
    startDate,
    endDate,
    label,
    isFiltered: Boolean(startDate || endDate),
    selectPreset,
    updateCustomDates,
    reset,
  };
}

/**
 * Bộ lọc thời gian chuẩn V2 (gọn, đồng nhất, hỗ trợ Tuỳ chọn ngày).
 */
export default function TimeFilterBar({
  preset = TIMEFRAME_IDS.ALL,
  startDate = '',
  endDate = '',
  onSelectPreset,
  onChangeDates,
  onReset,
  presets = DEFAULT_TIME_PRESETS,
  allowCustom = true,
  compact = false,
  className = '',
}) {
  const visiblePresets = allowCustom
    ? presets
    : presets.filter(p => p.id !== TIMEFRAME_IDS.CUSTOM);
  const isCustom = preset === TIMEFRAME_IDS.CUSTOM;
  const isFiltered = Boolean(startDate || endDate);

  return (
    <div className={`flex flex-wrap items-center gap-1.5 ${className}`}>
      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-400 mr-0.5">
        <Calendar className="w-3.5 h-3.5" />
        {!compact && <span className="uppercase tracking-wider">Kỳ:</span>}
      </span>

      <div className="inline-flex flex-wrap items-center gap-1 p-0.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700">
        {visiblePresets.map(p => {
          const active = preset === p.id;
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => onSelectPreset && onSelectPreset(p.id)}
              className={`${compact ? 'px-2 py-1 text-[11px]' : 'px-2.5 py-1 text-xs'} rounded-lg font-semibold transition-all cursor-pointer ${
                active
                  ? 'bg-[#0F3D2E] dark:bg-emerald-700 text-[#F8F6F1] shadow-2xs'
                  : 'text-[#526158] dark:text-[#8FA399] hover:text-[#12261E] dark:hover:text-[#F4F1EA]'
              }`}
            >
              {p.label}
            </button>
          );
        })}
      </div>

      {allowCustom && isCustom && onChangeDates && (
        <div className="flex items-center gap-1.5 flex-wrap">
          <input
            type="date"
            value={startDate}
            onChange={e => onChangeDates(e.target.value, endDate)}
            className="px-2 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            aria-label="Từ ngày"
          />
          <span className="text-[11px] text-slate-400">→</span>
          <input
            type="date"
            value={endDate}
            onChange={e => onChangeDates(startDate, e.target.value)}
            className="px-2 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            aria-label="Đến ngày"
          />
        </div>
      )}

      {isFiltered && onReset && (
        <button
          type="button"
          onClick={onReset}
          className="inline-flex items-center gap-0.5 px-2 py-1 rounded-lg text-[11px] font-semibold text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
          title="Xoá bộ lọc thời gian"
        >
          <X className="w-3 h-3" />
          <span>Xoá lọc</span>
        </button>
      )}
    </div>
  );
}
