import { useEffect, useMemo, useState } from 'react';
import { fetchStockFinancials } from '../../utils/api.js';
import { computeEarningsSeasonRadar } from '../../utils/portfolioMacroEarnings.js';
import { getStockColor } from '../../utils/format.js';
import AiCopilotCard from '../common/AiCopilotCard.jsx';

function tierBadge(tier) {
  switch (tier) {
    case 'breakout':
      return { icon: '🚀', cls: 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/60' };
    case 'solid':
      return { icon: '✅', cls: 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800/60' };
    case 'declining':
      return { icon: '⚠️', cls: 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800/60' };
    case 'flat':
      return { icon: '⚖️', cls: 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800/60' };
    default:
      return { icon: '⏳', cls: 'bg-gray-100 dark:bg-slate-800 text-gray-500 dark:text-slate-400 border-gray-200 dark:border-slate-700' };
  }
}

function fmtGrowth(val) {
  if (val == null || Number.isNaN(val)) return '—';
  return `${val >= 0 ? '+' : ''}${val}%`;
}

function growthColor(val) {
  if (val == null) return 'text-gray-400 dark:text-slate-500';
  if (val >= 15) return 'text-emerald-600 dark:text-emerald-400 font-black';
  if (val > 0) return 'text-emerald-600 dark:text-emerald-400 font-bold';
  if (val <= -15) return 'text-rose-600 dark:text-rose-400 font-black';
  if (val < 0) return 'text-rose-500 dark:text-rose-400 font-bold';
  return 'text-gray-600 dark:text-slate-300';
}

export default function EarningsSeasonRadarCard({
  portfolio = [],
  watchlist = [],
  fundamentalsMap = {},
  onSelectSymbolModal,
}) {
  const [includeWatchlist, setIncludeWatchlist] = useState(false);
  const [financialsMap, setFinancialsMap] = useState({});
  const [loading, setLoading] = useState(false);

  const targetSymbolsKey = useMemo(() => {
    const set = new Set((portfolio || []).filter(p => p && p.symbol && p.totalQty > 0).map(p => p.symbol.toUpperCase()));
    if (includeWatchlist) {
      (watchlist || []).forEach(w => {
        if (w?.symbol) set.add(w.symbol.toUpperCase());
      });
    }
    return Array.from(set).sort().join(',');
  }, [portfolio, watchlist, includeWatchlist]);

  useEffect(() => {
    if (!targetSymbolsKey) return;
    const symbols = targetSymbolsKey.split(',').filter(sym => sym && !financialsMap[sym]);
    if (symbols.length === 0) return;

    let isMounted = true;
    setLoading(true);
    Promise.allSettled(
      symbols.map(sym => fetchStockFinancials(sym).then(data => ({ sym, data })))
    )
      .then((results) => {
        if (!isMounted) return;
        const patch = {};
        results.forEach(r => {
          if (r.status === 'fulfilled' && r.value?.data) {
            patch[r.value.sym] = r.value.data;
          }
        });
        if (Object.keys(patch).length > 0) {
          setFinancialsMap(prev => ({ ...prev, ...patch }));
        }
      })
      .finally(() => {
        if (isMounted) setLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [targetSymbolsKey]);

  const radar = useMemo(() => {
    return computeEarningsSeasonRadar({
      portfolio,
      watchlist,
      fundamentalsMap,
      financialsMap,
      includeWatchlist,
    });
  }, [portfolio, watchlist, fundamentalsMap, financialsMap, includeWatchlist]);

  const { items, summary } = radar;

  if (items.length === 0) {
    return (
      <div className="py-12 text-center text-xs text-gray-400 dark:text-slate-500">
        <span className="text-3xl block mb-2">📑</span>
        <p className="font-bold text-gray-700 dark:text-slate-300">Chưa có cổ phiếu để quét BCTC quý</p>
        <p className="mt-1">Thêm mã vào danh mục hoặc bật Watchlist để theo dõi mùa báo cáo tài chính.</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* 1. HEADER & BỘ LỌC WATCHLIST */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex items-center gap-2 flex-wrap text-xs">
          <span className="px-2.5 py-1 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 font-bold border border-indigo-200/70 dark:border-indigo-800/60">
            📅 Kỳ BCTC mới nhất: {summary.latestPeriod}
          </span>
          {loading && (
            <span className="text-[11px] text-gray-400 animate-pulse">⏳ Đang nạp BCTC quý...</span>
          )}
        </div>

        {watchlist.length > 0 && (
          <button
            type="button"
            onClick={() => setIncludeWatchlist(v => !v)}
            className={`text-xs font-bold px-3 py-1.5 rounded-xl border transition-all cursor-pointer self-start sm:self-auto ${
              includeWatchlist
                ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                : 'bg-white dark:bg-slate-800 text-gray-600 dark:text-slate-300 border-gray-200 dark:border-slate-700 hover:border-indigo-400'
            }`}
          >
            {includeWatchlist ? `✓ Đang quét kèm Watchlist (${watchlist.length})` : `+ Quét thêm Watchlist (${watchlist.length})`}
          </button>
        )}
      </div>

      {/* 2. LƯỚI 4 THẺ KPI TỔNG QUAN MÙA BCTC */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="bg-gray-50/80 dark:bg-slate-800/40 p-3.5 rounded-2xl border border-gray-100 dark:border-slate-800">
          <span className="text-[10px] font-bold uppercase text-gray-400 dark:text-slate-500">🚀 Bứt Phá / Tăng Tốt</span>
          <div className="text-xl font-black font-mono text-emerald-600 dark:text-emerald-400 mt-1">
            {summary.breakoutCount + summary.solidCount}
            <span className="text-xs font-bold text-gray-400"> / {summary.coveredCount} mã</span>
          </div>
          <p className="text-[11px] text-gray-400 mt-0.5">
            {summary.breakoutCount} bứt phá · {summary.decliningCount} suy giảm
          </p>
        </div>

        <div className="bg-gray-50/80 dark:bg-slate-800/40 p-3.5 rounded-2xl border border-gray-100 dark:border-slate-800">
          <span className="text-[10px] font-bold uppercase text-gray-400 dark:text-slate-500">TB Tăng Trưởng LNST YoY</span>
          <div className={`text-xl font-black font-mono mt-1 ${growthColor(summary.avgProfitYoY)}`}>
            {fmtGrowth(summary.avgProfitYoY)}
          </div>
          <p className="text-[11px] text-gray-400 mt-0.5">LNST Cổ đông công ty mẹ</p>
        </div>

        <div className="bg-gray-50/80 dark:bg-slate-800/40 p-3.5 rounded-2xl border border-gray-100 dark:border-slate-800">
          <span className="text-[10px] font-bold uppercase text-gray-400 dark:text-slate-500">TB Tăng Doanh Thu YoY</span>
          <div className={`text-xl font-black font-mono mt-1 ${growthColor(summary.avgRevenueYoY)}`}>
            {fmtGrowth(summary.avgRevenueYoY)}
          </div>
          <p className="text-[11px] text-gray-400 mt-0.5">So với cùng kỳ năm trước</p>
        </div>

        <div className="bg-gray-50/80 dark:bg-slate-800/40 p-3.5 rounded-2xl border border-gray-100 dark:border-slate-800">
          <span className="text-[10px] font-bold uppercase text-gray-400 dark:text-slate-500">Độ Phủ Dữ Liệu Quý</span>
          <div className="text-xl font-black font-mono text-gray-800 dark:text-slate-100 mt-1">
            {summary.coveredCount}/{summary.totalSymbols}
          </div>
          <p className="text-[11px] text-gray-400 mt-0.5">Mã đã có BCTC theo quý</p>
        </div>
      </div>

      {/* 3. BẢNG XẾP HẠNG MÙA BCTC */}
      <div className="overflow-x-auto rounded-2xl border border-gray-100 dark:border-slate-800">
        <table className="w-full text-xs text-left">
          <thead>
            <tr className="bg-gray-50/80 dark:bg-slate-800/60 border-b border-gray-100 dark:border-slate-800 text-[10px] uppercase tracking-wider text-gray-500 dark:text-slate-400">
              <th className="py-2.5 px-3 font-bold">Mã CP</th>
              <th className="py-2.5 px-3 font-bold text-center">Kỳ Quý</th>
              <th className="py-2.5 px-3 font-bold text-right">Doanh Thu (Tỷ)</th>
              <th className="py-2.5 px-3 font-bold text-right">DT YoY / QoQ</th>
              <th className="py-2.5 px-3 font-bold text-right">LNST Mẹ (Tỷ)</th>
              <th className="py-2.5 px-3 font-bold text-right">LN YoY / QoQ</th>
              <th className="py-2.5 px-3 font-bold text-right">Biên Ròng (Δ)</th>
              <th className="py-2.5 px-3 font-bold text-right">CFO/LNST</th>
              <th className="py-2.5 px-3 font-bold text-right">Điểm & Tín Hiệu</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100 dark:divide-slate-800/70">
            {items.map((row) => {
              const badge = tierBadge(row.tier);
              const color = getStockColor(row.symbol);
              return (
                <tr key={row.symbol} className="hover:bg-gray-50/70 dark:hover:bg-slate-800/40 transition-colors">
                  <td className="py-2.5 px-3">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onSelectSymbolModal && onSelectSymbolModal(row.symbol)}
                        className="inline-flex items-center px-2 py-0.5 rounded-lg text-xs font-black border cursor-pointer"
                        style={{ backgroundColor: `${color}15`, borderColor: `${color}40`, color }}
                      >
                        {row.symbol}
                      </button>
                      {!row.isHolding && (
                        <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300">
                          WL
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="py-2.5 px-3 text-center font-mono font-bold text-gray-600 dark:text-slate-300">
                    {row.latestPeriod}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono text-gray-700 dark:text-slate-200">
                    {row.revenue != null ? row.revenue.toLocaleString('vi-VN') : '—'}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono">
                    <div className={growthColor(row.revenueYoY)}>{fmtGrowth(row.revenueYoY)}</div>
                    <div className="text-[10px] text-gray-400">QoQ: {fmtGrowth(row.revenueQoQ)}</div>
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono font-bold text-gray-800 dark:text-slate-100">
                    {row.netIncome != null ? row.netIncome.toLocaleString('vi-VN') : '—'}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono">
                    <div className={growthColor(row.profitYoY)}>{fmtGrowth(row.profitYoY)}</div>
                    <div className="text-[10px] text-gray-400">QoQ: {fmtGrowth(row.profitQoQ)}</div>
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono text-gray-700 dark:text-slate-200">
                    {row.netMargin != null ? `${row.netMargin}%` : '—'}
                    {row.netMarginDelta != null && (
                      <div className={`text-[10px] ${row.netMarginDelta >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'}`}>
                        {row.netMarginDelta >= 0 ? '+' : ''}{row.netMarginDelta}đ%
                      </div>
                    )}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono font-bold">
                    {row.cfoToNetIncome != null ? (
                      <span className={row.cfoToNetIncome >= 0.8 ? 'text-emerald-600 dark:text-emerald-400' : (row.cfoToNetIncome < 0 ? 'text-rose-500' : 'text-amber-600')}>
                        {row.cfoToNetIncome}x
                      </span>
                    ) : (
                      <span className="text-gray-400">—</span>
                    )}
                  </td>
                  <td className="py-2.5 px-3 text-right whitespace-nowrap">
                    <span className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full border ${badge.cls}`}>
                      <span>{badge.icon}</span>
                      <span>{row.tierLabel}</span>
                      {row.earningsScore != null && <span className="font-mono opacity-80">({row.earningsScore})</span>}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Bản Tin Tóm Tắt Mùa BCTC Từ AI */}
      <AiCopilotCard
        scope="earnings_digest"
        entityKey={`earnings_${radar?.items?.length || 0}`}
        title="AI Earnings Digest — Điểm Sáng & Cảnh Báo Mùa BCTC"
        subtitle="Tổng hợp nhanh doanh nghiệp tăng trưởng lợi nhuận thực chất bằng tiền mặt và cảnh báo mã suy yếu biên LN"
        buttonLabel="Tóm tắt mùa BCTC bằng AI"
        compact
        buildContext={() => {
          const list = radar?.items || [];
          return {
            totalScanned: list.length,
            topGrowers: list.filter(r => r.tier === 'breakout' || r.tier === 'solid').slice(0, 5).map(r => r.symbol),
            weakSpots: list.filter(r => r.tier === 'declining').slice(0, 5).map(r => r.symbol),
            items: list.slice(0, 12).map(r => ({
              symbol: r.symbol,
              inPortfolio: r.isHolding,
              period: r.latestQuarter,
              revYoY: r.revenueYoY,
              npatYoY: r.npatYoY,
              cfoToNi: r.cfoToNetIncome,
              tier: r.tierLabel,
              score: r.earningsScore,
            })),
          };
        }}
      />
    </div>
  );
}
