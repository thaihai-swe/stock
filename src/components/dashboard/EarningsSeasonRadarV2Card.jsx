import { useEffect, useMemo, useState } from 'react';
import { FileBarChart2, Loader2, Search } from 'lucide-react';
import { Badge, Card, EmptyState } from '../../shared/ui/index.js';
import { fetchStockFinancials } from '../../utils/api.js';
import { analyzeEarningsDelta } from '../../utils/earningsDeltaAnalyzer.js';

export default function EarningsSeasonRadarV2Card({
  portfolio = [],
  watchlist = [],
  onOpenResearch,
}) {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [scope, setScope] = useState('all'); // 'all' | 'portfolio' | 'watchlist'

  const targets = useMemo(() => {
    const portSet = new Set(portfolio.filter(p => p.totalQty > 0).map(p => p.symbol.toUpperCase()));
    const watchSet = new Set(watchlist.map(w => w.symbol.toUpperCase()));
    const all = Array.from(new Set([...portSet, ...watchSet])).sort();
    return all.map(sym => ({
      symbol: sym,
      inPortfolio: portSet.has(sym),
      inWatchlist: watchSet.has(sym),
    }));
  }, [portfolio, watchlist]);

  const targetsKey = targets.map(t => t.symbol).join(',');

  useEffect(() => {
    if (!targetsKey) {
      setRows([]);
      return;
    }
    let active = true;
    setLoading(true);

    Promise.allSettled(
      targets.map(async t => {
        const fin = await fetchStockFinancials(t.symbol);
        const delta = analyzeEarningsDelta(fin, { compareMode: 'yoy' });
        const revMetric = delta?.metrics?.find(m => m.key === 'revenue');
        const niMetric = delta?.metrics?.find(m => m.key === 'netIncome');
        const marginMetric = delta?.metrics?.find(m => m.key === 'netMargin');
        const cfoMetric = delta?.metrics?.find(m => m.key === 'cfoToNetIncome');

        return {
          ...t,
          hasData: Boolean(delta?.hasData),
          period: delta?.currentPeriod || '—',
          revYoY: revMetric?.pctChange ?? null,
          niYoY: niMetric?.pctChange ?? null,
          netMargin: marginMetric?.current ?? null,
          cfoRatio: cfoMetric?.current ?? null,
          verdict: delta?.verdict?.label || 'Chưa có BCTC',
          tone: delta?.verdict?.tone || 'neutral',
        };
      })
    )
      .then(results => {
        if (!active) return;
        const parsed = results.map((r, idx) =>
          r.status === 'fulfilled'
            ? r.value
            : { ...targets[idx], hasData: false, period: '—', revYoY: null, niYoY: null, netMargin: null, cfoRatio: null, verdict: 'Chưa đồng bộ', tone: 'neutral' }
        );
        parsed.sort((a, b) => (b.niYoY ?? -999) - (a.niYoY ?? -999));
        setRows(parsed);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => { active = false; };
  }, [targetsKey]);

  const visibleRows = useMemo(() => {
    if (scope === 'portfolio') return rows.filter(r => r.inPortfolio);
    if (scope === 'watchlist') return rows.filter(r => r.inWatchlist);
    return rows;
  }, [rows, scope]);

  const fmtPct = (v) => (v == null ? '—' : `${v >= 0 ? '+' : ''}${Number(v).toFixed(1)}%`);

  return (
    <Card
      title="Radar Mùa BCTC (Danh Mục & Watchlist)"
      subtitle="Quét nhanh tăng trưởng Doanh thu, LNST YoY, Biên ròng và Chất lượng dòng tiền quý mới nhất"
      icon={FileBarChart2}
      action={
        <div className="inline-flex p-0.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-[11px] font-bold">
          {[
            { id: 'all', label: `Tất cả (${rows.length})` },
            { id: 'portfolio', label: 'Đang giữ' },
            { id: 'watchlist', label: 'Watchlist' },
          ].map(t => (
            <button
              key={t.id}
              type="button"
              onClick={() => setScope(t.id)}
              className={`px-2.5 py-1 rounded-lg cursor-pointer transition-colors ${
                scope === t.id
                  ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-300 shadow-2xs'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      }
      bodyClassName="p-0"
    >
      {loading ? (
        <div className="py-12 flex items-center justify-center gap-2 text-xs text-slate-400">
          <Loader2 className="w-4 h-4 animate-spin text-indigo-500" />
          <span>Đang quét BCTC quý mới nhất cho {targets.length} mã...</span>
        </div>
      ) : visibleRows.length === 0 ? (
        <EmptyState icon={FileBarChart2} title="Chưa có mã nào để quét BCTC" />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-500 dark:text-slate-400 uppercase text-[10px] border-b border-slate-100 dark:border-slate-800">
              <tr>
                <th className="text-left px-4 py-2.5">Mã CP</th>
                <th className="text-left px-3 py-2.5">Kỳ BCTC</th>
                <th className="text-right px-3 py-2.5">Doanh thu YoY</th>
                <th className="text-right px-3 py-2.5">LNST YoY</th>
                <th className="text-right px-3 py-2.5">Biên ròng</th>
                <th className="text-right px-3 py-2.5">CFO / LNST</th>
                <th className="text-right px-4 py-2.5">Tín hiệu</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {visibleRows.map(r => (
                <tr key={r.symbol} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                  <td className="px-4 py-2.5">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onOpenResearch && onOpenResearch(r.symbol)}
                        className="font-extrabold text-sm text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer inline-flex items-center gap-1"
                      >
                        <span>{r.symbol}</span>
                        <Search className="w-3 h-3 opacity-60" />
                      </button>
                      {r.inPortfolio && <Badge tone="info">Đang giữ</Badge>}
                    </div>
                  </td>
                  <td className="px-3 py-2.5 text-slate-500 font-semibold">{r.period}</td>
                  <td className={`px-3 py-2.5 text-right font-bold tabular-nums ${r.revYoY == null ? 'text-slate-400' : r.revYoY >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'}`}>
                    {fmtPct(r.revYoY)}
                  </td>
                  <td className={`px-3 py-2.5 text-right font-extrabold tabular-nums ${r.niYoY == null ? 'text-slate-400' : r.niYoY >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'}`}>
                    {fmtPct(r.niYoY)}
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums text-slate-700 dark:text-slate-300">
                    {r.netMargin != null ? `${Number(r.netMargin).toFixed(1)}%` : '—'}
                  </td>
                  <td className={`px-3 py-2.5 text-right font-bold tabular-nums ${r.cfoRatio == null ? 'text-slate-400' : r.cfoRatio >= 1 ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600'}`}>
                    {r.cfoRatio != null ? `${Number(r.cfoRatio).toFixed(2)}x` : '—'}
                  </td>
                  <td className="px-4 py-2.5 text-right">
                    <Badge tone={r.tone === 'positive' ? 'positive' : r.tone === 'negative' ? 'negative' : r.tone === 'warning' ? 'warning' : 'neutral'}>
                      {r.verdict}
                    </Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
