import { plColor } from '../../../utils/format.js';

const MONTHS = ['T1', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'T8', 'T9', 'T10', 'T11', 'T12'];

function getHeatCellClass(val) {
  if (val === null || val === undefined) {
    return 'text-slate-300 dark:text-slate-600 bg-transparent';
  }
  if (val >= 5) {
    return 'bg-emerald-500/35 dark:bg-emerald-500/35 text-emerald-900 dark:text-emerald-100 border border-emerald-500/45';
  }
  if (val > 0) {
    return 'bg-emerald-500/15 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-200 border border-emerald-500/25';
  }
  if (val === 0) {
    return 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700';
  }
  if (val <= -3) {
    return 'bg-rose-500/30 dark:bg-rose-500/35 text-rose-900 dark:text-rose-100 border border-rose-500/45';
  }
  return 'bg-rose-500/15 dark:bg-rose-500/20 text-rose-800 dark:text-rose-200 border border-rose-500/25';
}

export default function PerformanceMonthlyHeatmap({ heatmap = {}, benchLabel = 'VN-Index' }) {
  const rows = heatmap.rows || [];

  return (
    <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 sm:p-6 space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
            Bảng Nhiệt Lợi Nhuận Theo Tháng &amp; Năm (%)
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Theo dõi tính ổn định qua từng tháng lịch và tổng kết từng năm so với {benchLabel}.
          </p>
        </div>

        <div className="flex items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
          <span className="inline-flex items-center gap-1">
            <span className="w-3 h-3 rounded bg-rose-500/25 border border-rose-500/40" /> Âm
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-3 h-3 rounded bg-emerald-500/15 border border-emerald-500/30" /> Dương nhẹ
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-3 h-3 rounded bg-emerald-500/35 border border-emerald-500/50" /> Dương mạnh
          </span>
        </div>
      </div>

      {rows.length === 0 ? (
        <div className="py-8 text-center text-xs text-slate-400 dark:text-slate-500">
          Chưa đủ dữ liệu lịch sử theo tháng để hiển thị bảng nhiệt.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-center border-separate border-spacing-1 tabular-nums min-w-[720px]">
            <thead>
              <tr className="text-slate-500 dark:text-slate-400">
                <th className="py-1.5 px-2 text-left font-semibold">Năm</th>
                {MONTHS.map(m => (
                  <th key={m} className="py-1.5 px-1 font-semibold">{m}</th>
                ))}
                <th className="py-1.5 px-2 font-bold text-slate-800 dark:text-slate-200">Cả Năm</th>
                <th className="py-1.5 px-2 font-semibold">{benchLabel}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(row => (
                <tr key={row.year}>
                  <td className="py-2 px-2 text-left font-bold text-slate-800 dark:text-slate-100">
                    {row.year}
                  </td>
                  {row.months.map((val, idx) => {
                    const benchVal = row.benchMonths?.[idx];
                    return (
                      <td
                        key={idx}
                        title={
                          val != null
                            ? `Tháng ${idx + 1}/${row.year}: Danh mục ${val > 0 ? '+' : ''}${val}%${benchVal != null ? ` | ${benchLabel}: ${benchVal > 0 ? '+' : ''}${benchVal}%` : ''}`
                            : 'Chưa có dữ liệu'
                        }
                        className={`py-2 px-1 rounded-lg font-semibold transition-transform hover:scale-105 ${getHeatCellClass(val)}`}
                      >
                        {val == null ? '—' : `${val > 0 ? '+' : ''}${val.toFixed(1)}`}
                      </td>
                    );
                  })}
                  <td className={`py-2 px-2 rounded-lg font-bold bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700 ${plColor(row.yearlyPort)}`}>
                    {row.yearlyPort > 0 ? '+' : ''}{row.yearlyPort.toFixed(1)}%
                  </td>
                  <td className="py-2 px-2 rounded-lg font-medium text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/40 border border-slate-200/60 dark:border-slate-800">
                    {row.yearlyBench > 0 ? '+' : ''}{row.yearlyBench.toFixed(1)}%
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
