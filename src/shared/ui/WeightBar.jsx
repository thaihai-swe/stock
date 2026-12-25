/**
 * Hiển thị Tỷ trọng vốn kèm màu sắc theo mức độ tập trung + thanh tiến trình mini.
 * - >= 35%: Tập trung cao (rose)
 * - 20% - 34.9%: Tỷ trọng lớn (amber)
 * - 10% - 19.9%: Cân bằng (indigo)
 * - < 10%: Vệ tinh (emerald)
 */
export default function WeightBar({ weightPct = 0 }) {
  const val = Math.max(0, Math.min(100, Number(weightPct) || 0));

  let pillClass = 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border-emerald-200/70 dark:border-emerald-800/60';
  let barClass = 'bg-emerald-500';
  let levelTitle = 'Vị thế vệ tinh (<10% vốn cổ phiếu)';

  if (val >= 35) {
    pillClass = 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 border-rose-200/70 dark:border-rose-800/60';
    barClass = 'bg-rose-500';
    levelTitle = 'Tập trung rất cao (≥35% vốn cổ phiếu)';
  } else if (val >= 20) {
    pillClass = 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 border-amber-200/70 dark:border-amber-800/60';
    barClass = 'bg-amber-500';
    levelTitle = 'Tỷ trọng lớn (20% – 35% vốn cổ phiếu)';
  } else if (val >= 10) {
    pillClass = 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300 border-indigo-200/70 dark:border-indigo-800/60';
    barClass = 'bg-indigo-500';
    levelTitle = 'Tỷ trọng cân bằng (10% – 20% vốn cổ phiếu)';
  }

  return (
    <div className="inline-flex flex-col items-end gap-1" title={`${val.toFixed(1)}% · ${levelTitle}`}>
      <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold tabular-nums border ${pillClass}`}>
        {val.toFixed(1)}%
      </span>
      <div className="w-14 h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
        <div
          className={`h-full rounded-full transition-all ${barClass}`}
          style={{ width: `${Math.max(4, val)}%` }}
        />
      </div>
    </div>
  );
}
