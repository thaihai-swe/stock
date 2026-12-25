import { Building2 } from 'lucide-react';
import { Badge, Card } from '../../shared/ui/index.js';

export default function IndustrySpecificV2Card({ industrySpecific }) {
  if (!industrySpecific || !Array.isArray(industrySpecific.metrics) || industrySpecific.metrics.length === 0) {
    return null;
  }

  return (
    <Card
      title={`Chỉ Số Đặc Thù: ${industrySpecific.categoryName || 'Theo Ngành'}`}
      subtitle={industrySpecific.highlights || 'Bộ chỉ tiêu chuyên biệt theo mô hình kinh doanh ngành'}
      icon={Building2}
      badge={<Badge tone="brand">{industrySpecific.category || 'INDUSTRY'}</Badge>}
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {industrySpecific.metrics.map(m => {
          const hasVal = m.value !== null && m.value !== undefined && !Number.isNaN(Number(m.value));
          const ratingStr = String(m.rating || '');
          const isGood = /tốt|mạnh|an toàn|cao|đạt/i.test(ratingStr);
          const isWarn = /cảnh báo|rủi ro|yếu|thấp/i.test(ratingStr);

          return (
            <div
              key={m.id || m.name}
              className="p-3.5 rounded-xl bg-slate-50/80 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-700/60 space-y-1.5"
            >
              <div className="flex items-start justify-between gap-2">
                <span className="text-xs font-bold text-slate-800 dark:text-slate-100 leading-snug">
                  {m.name}
                </span>
                <Badge tone={hasVal ? (isGood ? 'positive' : isWarn ? 'negative' : 'info') : 'neutral'}>
                  {m.rating || (hasVal ? 'Đã tính' : 'Chưa có')}
                </Badge>
              </div>

              <div className="flex items-baseline justify-between gap-2 pt-0.5">
                <span className="text-lg font-black text-slate-900 dark:text-white tabular-nums">
                  {hasVal ? `${Number(m.value).toFixed(2)}${m.unit || ''}` : '—'}
                </span>
                {m.benchmark && (
                  <span className="text-[10px] font-semibold text-slate-400">
                    Chuẩn: {m.benchmark}
                  </span>
                )}
              </div>

              {m.desc && (
                <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                  {m.desc}
                </p>
              )}
            </div>
          );
        })}
      </div>
    </Card>
  );
}
