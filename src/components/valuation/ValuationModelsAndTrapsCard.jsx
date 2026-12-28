import { Fragment, useState } from 'react';
import {
  AlertTriangle,
  Calculator,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { Badge, Card } from '../../shared/ui/index.js';
import { formatVND } from '../../utils/format.js';

export default function ValuationModelsAndTrapsCard({ valuation = {}, currentPrice = 0, symbol = '' }) {
  const [expandedId, setExpandedId] = useState(null);
  const models = Array.isArray(valuation?.models10) ? valuation.models10 : [];
  const traps = valuation?.valuationTraps || null;

  if (models.length === 0 && !traps) return null;

  const trapsList = Array.isArray(traps?.trapsList) ? traps.trapsList : [];
  const activeTraps = trapsList.filter(t => t.active);

  return (
    <div className="space-y-5">
      {/* 1. Giải phẫu 10 mô hình định giá độc lập */}
      {models.length > 0 && (
        <Card
          title={`Giải Phẫu ${models.length} Mô Hình Định Lượng (${symbol})`}
          subtitle="Bấm vào từng mô hình để xem công thức và tham số tính toán chi tiết"
          icon={Calculator}
          badge={
            valuation.validModelsCount ? (
              <Badge tone="info">{valuation.validModelsCount} mô hình hợp lệ</Badge>
            ) : null
          }
          bodyClassName="p-0"
        >
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-500 dark:text-slate-400 uppercase text-[10px] border-b border-slate-100 dark:border-slate-800">
                <tr>
                  <th className="text-left px-4 py-2.5">Mô hình</th>
                  <th className="text-right px-3 py-2.5">Giá mục tiêu</th>
                  <th className="text-right px-3 py-2.5">Chênh lệch</th>
                  <th className="text-right px-3 py-2.5">Trọng số</th>
                  <th className="text-right px-4 py-2.5">Trạng thái</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {models.map((m, idx) => {
                  const price = Number(m.targetPrice || m.value || 0);
                  const diff = m.diffPercent != null
                    ? Number(m.diffPercent)
                    : (currentPrice > 0 && price > 0 ? ((price - currentPrice) / currentPrice) * 100 : null);
                  const rowKey = m.id || m.cleanName || m.name || `model-${idx}`;
                  const isExpanded = expandedId === rowKey;
                  const weightPct = m.weight != null ? (Number(m.weight) * 100).toFixed(0) : '—';

                  return (
                    <Fragment key={rowKey}>
                      <tr
                        onClick={() => setExpandedId(isExpanded ? null : rowKey)}
                        className={`hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors cursor-pointer ${
                          m.isOutlier ? 'opacity-60' : ''
                        }`}
                      >
                        <td className="px-4 py-2.5">
                          <div className="flex items-center gap-1.5 font-bold text-slate-900 dark:text-slate-100">
                            {isExpanded ? (
                              <ChevronUp className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            ) : (
                              <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            )}
                            <span>{m.cleanName || m.name}</span>
                          </div>
                        </td>
                        <td className="px-3 py-2.5 text-right font-extrabold text-slate-900 dark:text-slate-100 tabular-nums">
                          {price > 0 ? formatVND(price) : '—'}
                        </td>
                        <td className={`px-3 py-2.5 text-right font-bold tabular-nums ${
                          diff == null
                            ? 'text-slate-400'
                            : diff >= 10
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : diff < -10
                                ? 'text-rose-500'
                                : 'text-slate-600 dark:text-slate-300'
                        }`}>
                          {diff != null ? `${diff >= 0 ? '+' : ''}${diff.toFixed(1)}%` : '—'}
                        </td>
                        <td className="px-3 py-2.5 text-right text-slate-500 dark:text-slate-400 font-semibold tabular-nums">
                          {weightPct}%
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          {m.isOutlier ? (
                            <Badge tone="warning">Lọc ngoại lai</Badge>
                          ) : price > 0 ? (
                            <Badge tone="positive">{m.statusNote || 'Hợp lệ'}</Badge>
                          ) : (
                            <Badge tone="neutral">{m.statusNote || 'N/A'}</Badge>
                          )}
                        </td>
                      </tr>
                      {isExpanded && (
                        <tr key={`${m.id}_detail`} className="bg-slate-50/70 dark:bg-slate-800/40">
                          <td colSpan={5} className="px-5 py-3 text-[11px] text-slate-600 dark:text-slate-300 space-y-1">
                            {m.formula && (
                              <div>
                                <span className="font-bold text-slate-700 dark:text-slate-200">Công thức: </span>
                                <code className="font-mono text-indigo-600 dark:text-indigo-400">{m.formula}</code>
                              </div>
                            )}
                            {m.formulaDetail && (
                              <div className="text-slate-500 dark:text-slate-400">{m.formulaDetail}</div>
                            )}
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* 2. Rà soát 7 Bẫy Định Giá (Value Traps) */}
      {traps && (
        <Card
          title="Rà Soát Bẫy Định Giá (Value Trap Detector)"
          subtitle={traps.trapReason || 'Kiểm tra 7 rủi ro khiến cổ phiếu trông có vẻ rẻ giả tạo'}
          icon={activeTraps.length > 0 ? ShieldAlert : ShieldCheck}
          badge={
            <Badge tone={activeTraps.length === 0 ? 'positive' : activeTraps.length >= 2 ? 'negative' : 'warning'}>
              Rủi ro: {traps.trapLabel || (activeTraps.length === 0 ? 'THẤP' : 'CẢNH BÁO')} ({activeTraps.length}/{trapsList.length})
            </Badge>
          }
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {trapsList.map(t => (
              <div
                key={t.id}
                className={`p-3 rounded-xl border text-xs space-y-1 ${
                  t.active
                    ? 'bg-rose-50/70 dark:bg-rose-950/30 border-rose-200 dark:border-rose-900/60'
                    : 'bg-slate-50/70 dark:bg-slate-800/40 border-slate-200/70 dark:border-slate-700/60'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className={`font-bold flex items-center gap-1.5 ${
                    t.active ? 'text-rose-700 dark:text-rose-300' : 'text-slate-800 dark:text-slate-200'
                  }`}>
                    {t.active ? (
                      <AlertTriangle className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                    ) : (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                    )}
                    <span>{t.name}</span>
                  </span>
                  <Badge tone={t.active ? 'negative' : 'positive'}>
                    {t.active ? 'Cảnh báo' : 'An toàn'}
                  </Badge>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">{t.desc}</p>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
