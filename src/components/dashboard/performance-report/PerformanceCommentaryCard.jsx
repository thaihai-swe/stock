import { useEffect, useState } from 'react';
import AiCopilotCard from '../../common/AiCopilotCard.jsx';

const STORAGE_KEY = 'stock_performance_report_note';

export default function PerformanceCommentaryCard({ commentary = [], report = null }) {
  const [note, setNote] = useState(() => {
    try {
      return localStorage.getItem(STORAGE_KEY) || '';
    } catch {
      return '';
    }
  });
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        localStorage.setItem(STORAGE_KEY, note);
        if (note.trim().length > 0) {
          setSavedNotice(true);
          setTimeout(() => setSavedNotice(false), 1500);
        }
      } catch {}
    }, 500);
    return () => clearTimeout(timer);
  }, [note]);

  return (
    <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 sm:p-6 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
          Tổng Kết Đánh Giá Kỳ Báo Cáo
        </h3>
        <span className="text-[11px] text-slate-400 dark:text-slate-500">
          Tự động tổng hợp từ dữ liệu giao dịch &amp; lịch sử thị trường
        </span>
      </div>

      <div className="p-3.5 sm:p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800 text-xs leading-relaxed space-y-2 text-slate-700 dark:text-slate-200">
        {commentary.map((item, idx) => (
          <p key={idx}>
            <span className="font-bold text-slate-900 dark:text-white">• {item.title}: </span>
            {item.text}
          </p>
        ))}
      </div>

      {/* Trợ Lý Đánh Giá Hiệu Quả AI (AI Portfolio Review) */}
      {report && (
        <AiCopilotCard
          scope="performance_review"
          entityKey={`${report.meta?.period || 'ALL'}_${report.meta?.activeBenchmark || 'VNINDEX'}`}
          title="Đánh Giá Chuyên Sâu Từ AI (Portfolio Review)"
          subtitle="Phân tích mối liên hệ TWR vs XIRR, khả năng phòng thủ Up/Down Capture, nguồn gốc Alpha & gợi ý kỳ tới"
          buttonLabel="Nhận xét bằng AI"
          compact
          buildContext={() => ({
            period: report.meta?.period,
            benchLabel: report.meta?.benchLabel,
            kpis: report.kpis,
            winMonths: `${report.heatmap?.winningMonths || 0}/${report.heatmap?.totalMonths || 0}`,
            bestMonth: report.heatmap?.bestMonth,
            worstMonth: report.heatmap?.worstMonth,
            topContributors: (report.attribution?.contributors || []).slice(0, 3),
            topDetractors: (report.attribution?.detractors || []).slice(0, 3),
            topSectors: (report.attribution?.sectorAttribution || []).slice(0, 4),
            stockPct: report.snapshot?.stockPct,
            top5Concentration: report.snapshot?.top5Concentration,
            valuation: report.snapshot?.valuation,
          })}
        />
      )}

      <div>
        <div className="flex items-center justify-between mb-1">
          <label
            htmlFor="performance-report-personal-note"
            className="text-xs font-medium text-slate-500 dark:text-slate-400"
          >
            Ghi chú &amp; Kế hoạch kỳ tới (tự động lưu trên trình duyệt):
          </label>
          {savedNotice && (
            <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
              ✓ Đã lưu
            </span>
          )}
        </div>
        <textarea
          id="performance-report-personal-note"
          rows={2}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="VD: Duy trì tỷ trọng tiền mặt 15-20% chờ mùa BCTC quý tới, chốt lời từng phần nhóm đã đạt mục tiêu định giá..."
          className="w-full rounded-xl bg-slate-50/70 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/40 focus:border-indigo-500"
        />
      </div>
    </section>
  );
}
