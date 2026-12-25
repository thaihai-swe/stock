import { Layers } from 'lucide-react';
import { Badge, Card } from '../../shared/ui/index.js';
import { formatVND } from '../../utils/format.js';

function BandBar({ label, band = {}, currentPrice = 0, fallbackMetric = 0, unit = 'x' }) {
  const p25 = Number(band.p25 || 0);
  const p50 = Number(band.p50 || 0);
  const p75 = Number(band.p75 || 0);
  const cur = Number(band.current || 0) > 0 ? Number(band.current) : fallbackMetric;
  const hasCur = cur > 0;

  const minVal = p25 > 0 ? p25 * 0.8 : 0;
  const maxVal = p75 > 0 ? p75 * 1.2 : p50 > 0 ? p50 * 1.5 : 1;
  const range = maxVal - minVal || 1;
  const curPct = hasCur ? Math.max(4, Math.min(96, ((cur - minVal) / range) * 100)) : 50;

  const zoneTone = !hasCur
    ? 'neutral'
    : cur < p25
    ? 'positive'
    : cur <= p50
    ? 'info'
    : cur <= p75
    ? 'warning'
    : 'negative';

  const zoneText = !hasCur
    ? 'Chưa có'
    : cur < p25
    ? '< P25 (Rất rẻ)'
    : cur <= p50
    ? '≤ P50 (Dưới trung vị)'
    : cur <= p75
    ? 'P50 – P75'
    : '> P75 (Vùng đỉnh)';

  return (
    <div className="p-4 rounded-xl bg-slate-50/80 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800 space-y-3">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <span className="text-xs font-bold text-slate-700 dark:text-slate-200">{label}</span>
        <div className="flex items-center gap-1.5">
          <span className="text-sm font-black text-slate-900 dark:text-white tabular-nums">
            {hasCur ? `${cur.toFixed(2)}${unit}` : '—'}
          </span>
          <Badge tone={zoneTone}>{zoneText}</Badge>
        </div>
      </div>

      <div className="relative pt-2 pb-1">
        <div className="h-2 w-full rounded-full bg-gradient-to-r from-emerald-500 via-amber-400 to-rose-500 opacity-85" />
        {hasCur && (
          <div
            className="absolute top-0.5 -translate-x-1/2"
            style={{ left: `${curPct}%` }}
            title={`Hiện tại: ${cur.toFixed(2)}${unit}`}
          >
            <div className="w-3.5 h-3.5 rounded-full bg-indigo-600 border-2 border-white dark:border-slate-900 shadow-sm" />
          </div>
        )}
      </div>

      <div className="grid grid-cols-3 text-center text-[11px] pt-0.5">
        <div>
          <span className="text-[10px] text-slate-400 block">P25 (Đáy {band.yearsUsed || 5}N)</span>
          <span className="font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
            {p25 > 0 ? `${p25.toFixed(2)}${unit}` : '—'}
          </span>
        </div>
        <div>
          <span className="text-[10px] text-slate-400 block">P50 (Trung vị)</span>
          <span className="font-bold text-slate-700 dark:text-slate-200 tabular-nums">
            {p50 > 0 ? `${p50.toFixed(2)}${unit}` : '—'}
          </span>
          {band.mean != null && (
            <span className="text-[9px] text-slate-400 block">Mean {Number(band.mean).toFixed(2)}{unit}</span>
          )}
        </div>
        <div>
          <span className="text-[10px] text-slate-400 block">P75 (Đỉnh {band.yearsUsed || 5}N)</span>
          <span className="font-bold text-rose-500 tabular-nums">
            {p75 > 0 ? `${p75.toFixed(2)}${unit}` : '—'}
          </span>
        </div>
      </div>
    </div>
  );
}

export default function HistoricalValuationBandV2Card({
  historicalBands,
  currentPrice = 0,
  symbol = '',
  eps = 0,
  bvps = 0,
}) {
  if (!historicalBands) return null;

  const { peBand = {}, pbBand = {}, priceBands = {} } = historicalBands;
  const hasAnyBand = (peBand.p50 || 0) > 0 || (pbBand.p50 || 0) > 0;
  if (!hasAnyBand) return null;

  const fallbackPe = currentPrice > 0 && eps > 0 ? currentPrice / eps : 0;
  const fallbackPb = currentPrice > 0 && bvps > 0 ? currentPrice / bvps : 0;

  const milestones = [
    { label: 'P/E @ P25', sub: 'Đáy P/E', price: priceBands.peP25Price, tone: 'text-emerald-600 dark:text-emerald-400' },
    { label: 'P/E @ P50', sub: 'Trung vị P/E', price: priceBands.peP50Price, tone: 'text-indigo-600 dark:text-indigo-400' },
    { label: 'P/E @ P75', sub: 'Đỉnh P/E', price: priceBands.peP75Price, tone: 'text-rose-500' },
    { label: 'P/B @ P25', sub: 'Đáy P/B', price: priceBands.pbP25Price, tone: 'text-emerald-600 dark:text-emerald-400' },
    { label: 'P/B @ P50', sub: 'Trung vị P/B', price: priceBands.pbP50Price, tone: 'text-indigo-600 dark:text-indigo-400' },
    { label: 'P/B @ P75', sub: 'Đỉnh P/B', price: priceBands.pbP75Price, tone: 'text-rose-500' },
  ].filter(m => Number(m.price || 0) > 0);

  return (
    <Card
      title={`Dải Định Giá Lịch Sử P/E & P/B — ${symbol}`}
      subtitle={`So sánh bội số hiện tại với phân vị P25 – P50 – P75 chu kỳ ${peBand.yearsUsed || pbBand.yearsUsed || 5} năm`}
      icon={Layers}
      badge={currentPrice > 0 ? <Badge tone="info">Thị giá {formatVND(currentPrice)}</Badge> : null}
    >
      <div className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <BandBar
            label={`Dải P/E ${peBand.yearsUsed || 5} Năm`}
            band={peBand}
            currentPrice={currentPrice}
            fallbackMetric={fallbackPe}
          />
          <BandBar
            label={`Dải P/B ${pbBand.yearsUsed || 5} Năm`}
            band={pbBand}
            currentPrice={currentPrice}
            fallbackMetric={fallbackPb}
          />
        </div>

        {milestones.length > 0 && (
          <div className="space-y-2">
            <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
              Thị Giá Tương Ứng Từng Mốc Phân Vị Lịch Sử
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-center">
              {milestones.map(m => (
                <div
                  key={m.label}
                  className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800"
                >
                  <span className={`text-[10px] font-bold block ${m.tone}`}>{m.label}</span>
                  <span className="text-xs font-extrabold text-slate-900 dark:text-white mt-0.5 block tabular-nums">
                    {formatVND(m.price)}
                  </span>
                  <span className="text-[9px] text-slate-400">{m.sub}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </Card>
  );
}
