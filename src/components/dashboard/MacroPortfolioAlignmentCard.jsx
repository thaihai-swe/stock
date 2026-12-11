import { useEffect, useMemo, useState } from 'react';
import { fetchValuationMacro } from '../../utils/api.js';
import { computeMacroPortfolioAlignment } from '../../utils/portfolioMacroEarnings.js';
import { fmtMoney, getStockColor } from '../../utils/format.js';

function alignmentBadge(alignment) {
  if (alignment === 'tailwind') {
    return {
      label: '🌬️ Thuận pha',
      cls: 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/60',
    };
  }
  if (alignment === 'headwind') {
    return {
      label: '⚠️ Ngược pha',
      cls: 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800/60',
    };
  }
  return {
    label: '⚖️ Trung lập',
    cls: 'bg-gray-100 dark:bg-slate-800 text-gray-600 dark:text-slate-300 border-gray-200 dark:border-slate-700',
  };
}

export default function MacroPortfolioAlignmentCard({
  portfolio = [],
  marketPrices = {},
  fundamentalsMap = {},
  onSelectSymbolModal,
}) {
  const [macroData, setMacroData] = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let isMounted = true;
    setLoading(true);
    fetchValuationMacro()
      .then((res) => {
        if (isMounted && res) setMacroData(res);
      })
      .catch(() => {})
      .finally(() => {
        if (isMounted) setLoading(false);
      });
    return () => {
      isMounted = false;
    };
  }, []);

  const result = useMemo(() => {
    return computeMacroPortfolioAlignment({
      portfolio,
      marketPrices,
      fundamentalsMap,
      macroData,
    });
  }, [portfolio, marketPrices, fundamentalsMap, macroData]);

  if (loading && !macroData) {
    return (
      <div className="py-10 text-center text-xs text-gray-400 dark:text-slate-500 animate-pulse">
        ⏳ Đang kết nối pha chu kỳ vĩ mô & bản đồ 10 nhóm ngành GICS...
      </div>
    );
  }

  if (!result.hasData) {
    return (
      <div className="py-12 text-center text-xs text-gray-400 dark:text-slate-500">
        <span className="text-3xl block mb-2">🌐</span>
        <p className="font-bold text-gray-700 dark:text-slate-300">Chưa có cổ phiếu đang nắm giữ</p>
        <p className="mt-1">Thêm cổ phiếu vào danh mục để đối chiếu mức độ thuận pha với chu kỳ kinh tế vĩ mô hiện tại.</p>
      </div>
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
    missingTailwindSectors,
  } = result;

  const verdictStyle =
    verdictTier === 'excellent'
      ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/60'
      : verdictTier === 'good'
      ? 'bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800/60'
      : verdictTier === 'warning'
      ? 'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800/60'
      : 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800/60';

  return (
    <div className="space-y-4">
      {/* 1. BANNER PHA VĨ MÔ HIỆN TẠI & ĐIỂM TƯƠNG THÍCH DANH MỤC */}
      <div className="p-4 rounded-2xl bg-gradient-to-r from-indigo-50/80 via-white to-emerald-50/60 dark:from-slate-800/80 dark:via-slate-900 dark:to-emerald-950/30 border border-indigo-100 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs font-extrabold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
              🌐 Pha Vĩ Mô Hiện Tại:
            </span>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-black bg-indigo-600 text-white">
              {regime?.titleVi || regime?.phase || 'Đang cập nhật'}
            </span>
            <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${verdictStyle}`}>
              {verdict}
            </span>
          </div>
          {regime?.description && (
            <p className="text-xs text-gray-600 dark:text-slate-300 leading-relaxed max-w-3xl">
              {regime.description}
            </p>
          )}
        </div>

        <div className="flex items-center gap-4 shrink-0">
          <div className="text-right">
            <div className="text-[10px] font-bold uppercase tracking-wider text-gray-400 dark:text-slate-500">
              Điểm Thuận Pha
            </div>
            <div className="text-2xl font-black font-mono text-indigo-600 dark:text-indigo-400">
              {alignmentScore}<span className="text-xs font-bold text-gray-400">/100</span>
            </div>
            <div className="text-[11px] font-mono text-gray-500 dark:text-slate-400">
              Net Score: {weightedMacroScore >= 0 ? '+' : ''}{weightedMacroScore}
            </div>
          </div>
        </div>
      </div>

      {/* 2. THANH TỶ TRỌNG 3 NHÓM: THUẬN PHA · TRUNG LẬP · NGƯỢC PHA */}
      <div className="space-y-2">
        <div className="grid grid-cols-3 gap-3 text-xs">
          <div className="p-3 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/70 dark:border-emerald-800/50">
            <span className="text-[10px] font-bold uppercase text-emerald-700 dark:text-emerald-300">🌬️ Thuận Pha Vĩ Mô</span>
            <div className="text-lg font-black font-mono text-emerald-600 dark:text-emerald-400 mt-0.5">
              {tailwindWeightPct}%
            </div>
          </div>
          <div className="p-3 rounded-2xl bg-gray-50 dark:bg-slate-800/50 border border-gray-200/70 dark:border-slate-700/60">
            <span className="text-[10px] font-bold uppercase text-gray-500 dark:text-slate-400">⚖️ Trung Lập</span>
            <div className="text-lg font-black font-mono text-gray-700 dark:text-slate-200 mt-0.5">
              {neutralWeightPct}%
            </div>
          </div>
          <div className="p-3 rounded-2xl bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200/70 dark:border-rose-800/50">
            <span className="text-[10px] font-bold uppercase text-rose-700 dark:text-rose-300">⚠️ Ngược Pha Chu Kỳ</span>
            <div className="text-lg font-black font-mono text-rose-600 dark:text-rose-400 mt-0.5">
              {headwindWeightPct}%
            </div>
          </div>
        </div>

        {/* Stacked Progress Bar */}
        <div className="h-3 w-full rounded-full overflow-hidden flex bg-gray-100 dark:bg-slate-800">
          {tailwindWeightPct > 0 && (
            <div
              style={{ width: `${tailwindWeightPct}%` }}
              className="bg-emerald-500 transition-all duration-300"
              title={`Thuận pha: ${tailwindWeightPct}%`}
            />
          )}
          {neutralWeightPct > 0 && (
            <div
              style={{ width: `${neutralWeightPct}%` }}
              className="bg-slate-400 dark:bg-slate-600 transition-all duration-300"
              title={`Trung lập: ${neutralWeightPct}%`}
            />
          )}
          {headwindWeightPct > 0 && (
            <div
              style={{ width: `${headwindWeightPct}%` }}
              className="bg-rose-500 transition-all duration-300"
              title={`Ngược pha: ${headwindWeightPct}%`}
            />
          )}
        </div>
      </div>

      {/* 3. BẢNG CHI TIẾT TỪNG MÃ THEO 10 NHÓM NGÀNH GICS */}
      <div className="overflow-x-auto rounded-2xl border border-gray-100 dark:border-slate-800">
        <table className="w-full text-xs text-left">
          <thead>
            <tr className="bg-gray-50/80 dark:bg-slate-800/60 border-b border-gray-100 dark:border-slate-800 text-[10px] uppercase tracking-wider text-gray-500 dark:text-slate-400">
              <th className="py-2.5 px-3 font-bold">Mã CP</th>
              <th className="py-2.5 px-3 font-bold text-right">Tỷ Trọng</th>
              <th className="py-2.5 px-3 font-bold">Nhóm Ngành GICS</th>
              <th className="py-2.5 px-3 font-bold text-center">Hạng Vĩ Mô</th>
              <th className="py-2.5 px-3 font-bold text-right">Điểm Vĩ Mô</th>
              <th className="py-2.5 px-3 font-bold text-center">Khuyến Nghị Ngành</th>
              <th className="py-2.5 px-3 font-bold text-right">Trạng Thái</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100 dark:divide-slate-800/70">
            {holdings.map((h) => {
              const badge = alignmentBadge(h.alignment);
              const color = getStockColor(h.symbol);
              return (
                <tr key={h.symbol} className="hover:bg-gray-50/70 dark:hover:bg-slate-800/40 transition-colors">
                  <td className="py-2.5 px-3">
                    <button
                      type="button"
                      onClick={() => onSelectSymbolModal && onSelectSymbolModal(h.symbol)}
                      className="inline-flex items-center gap-1.5 font-black text-xs px-2 py-0.5 rounded-lg border cursor-pointer"
                      style={{ backgroundColor: `${color}15`, borderColor: `${color}40`, color }}
                    >
                      {h.symbol}
                    </button>
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono font-bold text-gray-800 dark:text-slate-100">
                    {h.weightPct}%
                    <div className="text-[10px] font-normal text-gray-400">{fmtMoney(h.marketValue)}đ</div>
                  </td>
                  <td className="py-2.5 px-3 font-semibold text-gray-700 dark:text-slate-200">
                    <span className="mr-1">{h.sectorIcon}</span>
                    {h.sectorName}
                  </td>
                  <td className="py-2.5 px-3 text-center font-mono font-bold text-gray-600 dark:text-slate-300">
                    {h.macroRank ? `#${h.macroRank}/10` : '—'}
                  </td>
                  <td className={`py-2.5 px-3 text-right font-mono font-black ${h.netScore > 0 ? 'text-emerald-600 dark:text-emerald-400' : (h.netScore < 0 ? 'text-rose-500' : 'text-gray-500')}`}>
                    {h.netScore > 0 ? '+' : ''}{h.netScore}
                  </td>
                  <td className="py-2.5 px-3 text-center">
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-gray-100 dark:bg-slate-800 text-gray-700 dark:text-slate-300">
                      {h.actionLabel}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 text-right">
                    <span className={`inline-block text-[10px] font-bold px-2 py-0.5 rounded-full border ${badge.cls}`}>
                      {badge.label}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* 4. GỢI Ý NHÓM NGÀNH THUẬN PHA ĐANG BỎ TRỐNG (0% TỶ TRỌNG) */}
      {missingTailwindSectors.length > 0 && (
        <div className="p-3.5 rounded-2xl bg-indigo-50/50 dark:bg-indigo-950/20 border border-indigo-100 dark:border-indigo-900/40 text-xs">
          <div className="font-bold text-indigo-800 dark:text-indigo-300 mb-1.5 flex items-center gap-1.5">
            <span>💡</span> Ngành đang hưởng lợi mạnh ở pha {regime?.titleVi || 'hiện tại'} nhưng danh mục chưa có (0%):
          </div>
          <div className="flex flex-wrap gap-2">
            {missingTailwindSectors.map((sec) => (
              <span
                key={sec.code || sec.gicsGroup}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-white dark:bg-slate-800 border border-indigo-200/70 dark:border-slate-700 text-gray-700 dark:text-slate-200 font-semibold"
              >
                <span>{sec.icon || '⭐'}</span>
                <span>{sec.name}</span>
                <span className="font-mono text-[10px] text-emerald-600 dark:text-emerald-400 font-black">
                  #{sec.rank} (+{sec.netScore})
                </span>
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
