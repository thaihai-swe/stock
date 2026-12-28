import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Compass, Globe2, Sparkles, Wind } from 'lucide-react';
import { Badge, Card, EmptyState, Metric, WeightBar } from '../../shared/ui/index.js';
import { fetchValuationMacro } from '../../utils/api.js';
import { computeMacroPortfolioAlignment } from '../../utils/portfolioMacroEarnings.js';
import { fmtMoney } from '../../utils/format.js';

function getAlignmentMeta(alignment) {
  if (alignment === 'tailwind') return { label: 'Thuận pha', tone: 'positive' };
  if (alignment === 'headwind') return { label: 'Ngược pha', tone: 'negative' };
  return { label: 'Trung tính', tone: 'neutral' };
}

export default function MacroPortfolioAlignmentV2Card({
  portfolio = [],
  marketPrices = {},
  fundamentalsMap = {},
  privacyMode = false,
  onSelectSymbolModal,
}) {
  const [macroData, setMacroData] = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    fetchValuationMacro()
      .then(res => {
        if (alive && res) setMacroData(res);
      })
      .catch(() => {})
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => { alive = false; };
  }, []);

  const result = useMemo(
    () => computeMacroPortfolioAlignment({ portfolio, marketPrices, fundamentalsMap, macroData }),
    [portfolio, marketPrices, fundamentalsMap, macroData]
  );

  const maskMoney = (v) => (privacyMode ? '••••••đ' : `${fmtMoney(Math.round(v || 0))}đ`);

  if (loading && !macroData) {
    return (
      <Card title="Đối Chiếu Danh Mục Với Pha Vĩ Mô 5 Pha" icon={Compass}>
        <div className="py-8 text-center text-xs text-slate-400 animate-pulse">
          Đang kết nối pha chu kỳ vĩ mô &amp; bản đồ 10 nhóm ngành GICS...
        </div>
      </Card>
    );
  }

  if (!result.hasData) {
    return (
      <Card title="Đối Chiếu Danh Mục Với Pha Vĩ Mô 5 Pha" icon={Compass}>
        <EmptyState
          icon={Globe2}
          title="Chưa có cổ phiếu đang nắm giữ"
          description="Thêm cổ phiếu vào danh mục để đối chiếu mức độ thuận pha với chu kỳ kinh tế vĩ mô hiện tại."
        />
      </Card>
    );
  }

  const {
    regime,
    alignmentScore,
    verdict,
    verdictTier,
    tailwindWeightPct,
    neutralWeightPct,
    headwindWeightPct,
    weightedMacroScore,
    holdings,
    missingTailwindSectors = [],
  } = result;

  const verdictTone =
    verdictTier === 'excellent'
      ? 'positive'
      : verdictTier === 'good'
      ? 'info'
      : verdictTier === 'warning'
      ? 'negative'
      : 'neutral';

  return (
    <Card
      title="Đối Chiếu Danh Mục Với Pha Vĩ Mô 5 Pha"
      subtitle="Đo mức độ tương thích giữa cơ cấu ngành bạn đang cầm và chu kỳ kinh tế vĩ mô hiện tại"
      icon={Compass}
      badge={<Badge tone={verdictTone}>{verdict}</Badge>}
    >
      <div className="space-y-5">
        {/* 4 KPI Tổng Quan */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <Metric
            label="Pha Vĩ Mô Hiện Tại"
            value={regime?.label || regime?.phase || 'Đang cập nhật'}
            delta={regime?.stance || null}
            deltaTone="info"
            subtext={regime?.description ? regime.description.slice(0, 48) + '…' : 'Chu kỳ 5 pha kinh tế VN'}
          />
          <Metric
            label="Điểm Hợp Pha Vĩ Mô"
            value={`${alignmentScore}/100`}
            delta={`Score ${weightedMacroScore >= 0 ? '+' : ''}${weightedMacroScore}`}
            deltaTone={alignmentScore >= 60 ? 'positive' : alignmentScore < 45 ? 'negative' : 'neutral'}
            subtext="Quy đổi từ trọng số 10 ngành GICS"
          />
          <Metric
            label="Tỷ Trọng Thuận Pha"
            value={`${tailwindWeightPct.toFixed(1)}%`}
            delta={`Trung tính ${neutralWeightPct.toFixed(1)}%`}
            deltaTone="positive"
            icon={Wind}
          />
          <Metric
            label="Tỷ Trọng Ngược Pha"
            value={`${headwindWeightPct.toFixed(1)}%`}
            delta={headwindWeightPct >= 30 ? 'Cần lưu ý cơ cấu' : 'Trong ngưỡng an toàn'}
            deltaTone={headwindWeightPct >= 30 ? 'negative' : 'positive'}
            icon={AlertTriangle}
          />
        </div>

        {/* Thanh phân bổ Thuận pha / Trung tính / Ngược pha */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            <span>Cơ cấu tỷ trọng theo chu kỳ vĩ mô</span>
            <span>
              <b className="text-emerald-600 dark:text-emerald-400">{tailwindWeightPct.toFixed(1)}% thuận</b> ·{' '}
              <b className="text-slate-600 dark:text-slate-300">{neutralWeightPct.toFixed(1)}% trung tính</b> ·{' '}
              <b className="text-rose-500">{headwindWeightPct.toFixed(1)}% ngược</b>
            </span>
          </div>
          <div className="h-2.5 w-full rounded-full overflow-hidden flex bg-slate-100 dark:bg-slate-800">
            {tailwindWeightPct > 0 && <div className="bg-emerald-500 h-full" style={{ width: `${tailwindWeightPct}%` }} />}
            {neutralWeightPct > 0 && <div className="bg-slate-400 dark:bg-slate-600 h-full" style={{ width: `${neutralWeightPct}%` }} />}
            {headwindWeightPct > 0 && <div className="bg-rose-500 h-full" style={{ width: `${headwindWeightPct}%` }} />}
          </div>
        </div>

        {/* Bảng chi tiết từng mã đang giữ */}
        <div className="overflow-x-auto rounded-xl border border-slate-100 dark:border-slate-800">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-500 dark:text-slate-400 uppercase text-[10px] font-bold border-b border-slate-100 dark:border-slate-800">
              <tr>
                <th className="text-left px-3.5 py-2.5">Mã CP</th>
                <th className="text-left px-3 py-2.5">Nhóm Ngành GICS</th>
                <th className="text-right px-3 py-2.5">Tỷ Trọng</th>
                <th className="text-right px-3 py-2.5">Giá Trị</th>
                <th className="text-right px-3 py-2.5">Điểm Ngành</th>
                <th className="text-right px-3.5 py-2.5">Trạng Thái Pha</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {holdings.map(h => {
                const badge = getAlignmentMeta(h.alignment);
                return (
                  <tr key={h.symbol} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="px-3.5 py-2.5">
                      <button
                        type="button"
                        onClick={() => onSelectSymbolModal && onSelectSymbolModal(h.symbol)}
                        className="font-extrabold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                      >
                        {h.symbol}
                      </button>
                    </td>
                    <td className="px-3 py-2.5 text-slate-700 dark:text-slate-300 font-medium">
                      {h.sectorName}
                      {h.macroRank ? <span className="text-[10px] text-slate-400 ml-1">(#{h.macroRank})</span> : null}
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      <WeightBar weightPct={h.weightPct} />
                    </td>
                    <td className="px-3 py-2.5 text-right font-semibold text-slate-700 dark:text-slate-200 tabular-nums whitespace-nowrap">
                      {maskMoney(h.marketValue)}
                    </td>
                    <td className={`px-3 py-2.5 text-right font-bold tabular-nums ${h.netScore > 0 ? 'text-emerald-600 dark:text-emerald-400' : h.netScore < 0 ? 'text-rose-500' : 'text-slate-400'}`}>
                      {h.netScore > 0 ? `+${h.netScore}` : h.netScore}
                    </td>
                    <td className="px-3.5 py-2.5 text-right whitespace-nowrap">
                      <Badge tone={badge.tone}>{badge.label}</Badge>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Gợi ý nhóm ngành thuận pha chưa có trong danh mục */}
        {missingTailwindSectors.length > 0 && (
          <div className="p-3.5 rounded-xl bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-200/70 dark:border-emerald-900/50 space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-800 dark:text-emerald-300">
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span>Nhóm ngành đang thuận pha vĩ mô nhưng bạn chưa nắm giữ:</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {missingTailwindSectors.map(sec => (
                <span
                  key={sec.gicsGroup || sec.name}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800/60 text-[11px] font-semibold text-slate-700 dark:text-slate-200"
                >
                  <span>{sec.name}</span>
                  <span className="text-emerald-600 dark:text-emerald-400 font-bold">+{sec.netScore}</span>
                </span>
              ))}
            </div>
          </div>
        )}
      </div>
    </Card>
  );
}
