import { plColor } from '../../../utils/format.js';

const TRAILING_COLS = [
  { key: '1M', label: '1T' },
  { key: '3M', label: '3T' },
  { key: '6M', label: '6T' },
  { key: 'YTD', label: 'YTD' },
  { key: '1Y', label: '1 Năm' },
  { key: 'CAGR', label: 'CAGR' },
  { key: 'ALL', label: 'Từ đầu' },
];

function fmtPct(val) {
  if (val === null || val === undefined || Number.isNaN(val)) return '—';
  return `${val > 0 ? '+' : ''}${Number(val).toFixed(1)}%`;
}

export default function PerformanceScorecardSection({
  trailing = {},
  kpis = {},
  heatmap = {},
  benchLabel = 'VN-Index',
  activeBenchmark = 'VNINDEX',
  hasVn30 = false,
}) {
  const activeKey = activeBenchmark === 'VN30' && hasVn30 ? 'vn30' : 'vni';

  const rows = [
    {
      label: 'Danh mục của bạn',
      isPrimary: true,
      values: TRAILING_COLS.map(c => trailing[c.key]?.port ?? null),
    },
    {
      label: 'VN-Index',
      values: TRAILING_COLS.map(c => trailing[c.key]?.vni ?? null),
    },
    ...(hasVn30
      ? [{
          label: 'VN30',
          values: TRAILING_COLS.map(c => trailing[c.key]?.vn30 ?? null),
        }]
      : []),
    {
      label: `Chênh lệch (vs ${benchLabel})`,
      isAlpha: true,
      values: TRAILING_COLS.map(c => {
        const p = trailing[c.key]?.port;
        const b = trailing[c.key]?.[activeKey];
        if (p == null || b == null) return null;
        return parseFloat((p - b).toFixed(1));
      }),
    },
  ];

  const upCap = kpis.upsideCapture ?? 100;
  const downCap = kpis.downsideCapture ?? 100;

  return (
    <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      {/* 4A. Bảng Hiệu Suất Đa Kỳ (7 cột) */}
      <div className="lg:col-span-7 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 sm:p-6 flex flex-col justify-between gap-4">
        <div>
          <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
            Hiệu Suất Tích Lũy Theo Kỳ (Trailing Performance)
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Đối chiếu lợi nhuận danh mục với chỉ số chuẩn qua các khung thời gian tiêu chuẩn.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-right border-collapse tabular-nums min-w-[480px]">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                <th className="py-2.5 px-2 text-left font-semibold">Chỉ tiêu</th>
                {TRAILING_COLS.map(col => (
                  <th key={col.key} className="py-2.5 px-2 font-semibold">{col.label}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {rows.map(row => (
                <tr
                  key={row.label}
                  className={
                    row.isAlpha
                      ? 'bg-slate-50/90 dark:bg-slate-800/50 font-semibold'
                      : row.isPrimary
                        ? 'font-bold text-slate-900 dark:text-slate-100'
                        : 'text-slate-600 dark:text-slate-400'
                  }
                >
                  <td className="py-2.5 px-2 text-left whitespace-nowrap">{row.label}</td>
                  {row.values.map((val, idx) => (
                    <td
                      key={idx}
                      className={`py-2.5 px-2 whitespace-nowrap ${
                        row.isAlpha || row.isPrimary ? plColor(val || 0) : ''
                      }`}
                    >
                      {fmtPct(val)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs">
          <div>
            <div className="text-slate-500 dark:text-slate-400">Tháng thắng thị trường</div>
            <div className="font-bold text-sm tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
              {heatmap.winningMonths ?? 0} / {heatmap.totalMonths ?? 0} tháng{' '}
              <span className="text-emerald-600 dark:text-emerald-400">({heatmap.winMonthsPct ?? 0}%)</span>
            </div>
          </div>
          <div>
            <div className="text-slate-500 dark:text-slate-400">Tháng tốt nhất</div>
            <div className="font-bold text-sm tabular-nums text-emerald-600 dark:text-emerald-400 mt-0.5">
              {heatmap.bestMonth ? `${fmtPct(heatmap.bestMonth.value)} ` : '—'}
              {heatmap.bestMonth && (
                <span className="text-xs font-normal text-slate-400">({heatmap.bestMonth.label})</span>
              )}
            </div>
          </div>
          <div>
            <div className="text-slate-500 dark:text-slate-400">Tháng tệ nhất</div>
            <div className="font-bold text-sm tabular-nums text-rose-600 dark:text-rose-400 mt-0.5">
              {heatmap.worstMonth ? `${fmtPct(heatmap.worstMonth.value)} ` : '—'}
              {heatmap.worstMonth && (
                <span className="text-xs font-normal text-slate-400">({heatmap.worstMonth.label})</span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* 4B. Thẻ Bắt Nhịp Thị Trường & Quản Trị Rủi Ro (5 cột) */}
      <div className="lg:col-span-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 sm:p-6 space-y-4">
        <div>
          <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
            Bắt Nhịp Thị Trường &amp; Quản Trị Rủi Ro
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Đo khả năng tấn công khi {benchLabel} tăng và phòng thủ khi {benchLabel} giảm.
          </p>
        </div>

        {/* Upside / Downside Capture Bars */}
        <div className="space-y-3 pt-1">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-700 dark:text-slate-200">Upside Capture (Bắt nhịp tăng)</span>
              <span className="font-bold tabular-nums text-emerald-600 dark:text-emerald-400">{upCap}%</span>
            </div>
            <div className="w-full h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                style={{ width: `${Math.min(100, Math.max(4, upCap / 1.5))}%` }}
              />
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              Khi {benchLabel} tăng 10%, danh mục tăng trung bình <b className="text-slate-700 dark:text-slate-200">{(upCap / 10).toFixed(1)}%</b>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-700 dark:text-slate-200">Downside Capture (Phòng thủ nhịp giảm)</span>
              <span className="font-bold tabular-nums text-indigo-600 dark:text-indigo-400">{downCap}%</span>
            </div>
            <div className="w-full h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full rounded-full bg-indigo-500 transition-all duration-300"
                style={{ width: `${Math.min(100, Math.max(4, downCap / 1.5))}%` }}
              />
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              Khi {benchLabel} giảm 10%, danh mục giảm trung bình <b className="text-slate-700 dark:text-slate-200">{(downCap / 10).toFixed(1)}%</b>
            </div>
          </div>
        </div>

        {/* Lưới 4 chỉ số rủi ro chuẩn định lượng */}
        <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
          <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
            <div className="text-slate-500 dark:text-slate-400">Beta thực tế</div>
            <div className="font-bold text-sm tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
              {kpis.beta ?? '—'}
            </div>
          </div>
          <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
            <div className="text-slate-500 dark:text-slate-400">Độ biến động (Năm)</div>
            <div className="font-bold text-sm tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
              {kpis.portVolatility ?? 0}%{' '}
              <span className="text-[11px] font-normal text-slate-400">vs {kpis.benchVolatility ?? 0}%</span>
            </div>
          </div>
          <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
            <div className="text-slate-500 dark:text-slate-400">Information Ratio</div>
            <div className={`font-bold text-sm tabular-nums mt-0.5 ${plColor(kpis.informationRatio || 0)}`}>
              {kpis.informationRatio ?? 0}
            </div>
          </div>
          <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
            <div className="text-slate-500 dark:text-slate-400">Tracking Error</div>
            <div className="font-bold text-sm tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
              {kpis.trackingError ?? 0}%
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
