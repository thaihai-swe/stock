import { useEffect, useMemo, useState } from 'react';
import {
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
} from 'recharts';
import { fetchStockFinancials } from '../../utils/api.js';
import { getStockColor } from '../../utils/format.js';
import { computePortfolioPhilosophies } from '../../utils/portfolioIntelligence.js';

function scoreColorClass(score) {
  if (score >= 80) return 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/50';
  if (score >= 60) return 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800/50';
  if (score >= 40) return 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800/50';
  return 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800/50';
}

export default function PortfolioPhilosophiesCard({
  portfolio = [],
  marketPrices = {},
  fundamentalsMap = {},
  onSelectSymbolModal,
}) {
  const activePortfolio = useMemo(
    () => portfolio.filter(p => p && p.symbol && p.totalQty > 0),
    [portfolio]
  );
  const symbolsKey = activePortfolio.map(p => p.symbol).sort().join(',');

  const [financialsBySymbol, setFinancialsBySymbol] = useState({});
  const [focusPhil, setFocusPhil] = useState('all'); // 'all' | 'buffett' | 'graham' | 'lynch' | 'canslim'

  useEffect(() => {
    if (activePortfolio.length === 0) return;
    let isMounted = true;
    Promise.allSettled(
      activePortfolio.map(p =>
        fetchStockFinancials(p.symbol).then(res => ({ sym: p.symbol.toUpperCase(), res }))
      )
    ).then(results => {
      if (!isMounted) return;
      const map = {};
      results.forEach(r => {
        if (r.status === 'fulfilled' && r.value?.res) {
          map[r.value.sym] = r.value.res;
        }
      });
      setFinancialsBySymbol(map);
    });
    return () => {
      isMounted = false;
    };
  }, [symbolsKey]);

  const philData = useMemo(() => {
    return computePortfolioPhilosophies({
      portfolio: activePortfolio,
      marketPrices,
      fundamentalsMap,
      financialsBySymbol,
    });
  }, [activePortfolio, marketPrices, fundamentalsMap, financialsBySymbol]);

  if (activePortfolio.length === 0) {
    return (
      <div className="py-12 text-center text-gray-400 dark:text-slate-500 text-xs">
        <span className="text-3xl block mb-2">🏛️</span>
        <p className="font-bold text-gray-700 dark:text-slate-300">Chưa có cổ phiếu đang nắm giữ</p>
        <p className="mt-1">Thêm cổ phiếu để chấm điểm toàn danh mục theo 4 triết lý Buffett, Graham, Peter Lynch và CANSLIM.</p>
      </div>
    );
  }

  const { items, philosophyScores, summary } = philData;
  const dom = summary.dominantPhilosophy;

  const sortedItems = useMemo(() => {
    if (focusPhil === 'all') return items;
    return [...items].sort((a, b) => (b.scores[focusPhil] || 0) - (a.scores[focusPhil] || 0));
  }, [items, focusPhil]);

  const radarChartData = philosophyScores.map(p => ({
    subject: p.shortName,
    score: p.score,
    fullMark: 100,
  }));

  return (
    <div className="space-y-4">
      {/* Hero Banner Phong cách chủ đạo + Cảnh báo mã lệch chuẩn */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center bg-gray-50/80 dark:bg-slate-800/40 p-4 rounded-2xl border border-gray-100 dark:border-slate-800">
        <div className="lg:col-span-5 h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <RadarChart data={radarChartData} outerRadius="72%">
              <PolarGrid stroke="#94a3b8" strokeOpacity={0.3} />
              <PolarAngleAxis dataKey="subject" tick={{ fontSize: 11, fontWeight: 700, fill: '#64748b' }} />
              <PolarRadiusAxis angle={30} domain={[0, 100]} tick={{ fontSize: 9, fill: '#94a3b8' }} />
              <Tooltip formatter={(v) => [`${v}/100 điểm`, 'Điểm gia quyền']} />
              <Radar
                name="Danh mục của bạn"
                dataKey="score"
                stroke="#6366f1"
                strokeWidth={2.5}
                fill="#6366f1"
                fillOpacity={0.28}
              />
            </RadarChart>
          </ResponsiveContainer>
        </div>

        <div className="lg:col-span-7 space-y-3 text-xs">
          {dom && (
            <div className="p-3.5 rounded-2xl bg-indigo-50/80 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800/60">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
                  {dom.icon} Phong cách chủ đạo của danh mục
                </span>
                <span className="text-base font-black text-indigo-700 dark:text-indigo-300 font-mono">
                  {dom.score}/100
                </span>
              </div>
              <p className="text-sm font-black text-gray-900 dark:text-white mt-0.5">{dom.name}</p>
              <p className="text-[11px] text-gray-600 dark:text-slate-300 mt-0.5">{dom.tagline}</p>
            </div>
          )}

          {/* 4 Thẻ điểm bấm để sắp xếp bảng */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {philosophyScores.map(p => {
              const isSelected = focusPhil === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setFocusPhil(prev => (prev === p.id ? 'all' : p.id))}
                  className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                      : 'bg-white dark:bg-slate-900 border-gray-200/80 dark:border-slate-700 hover:border-indigo-400'
                  }`}
                >
                  <div className="text-[10px] font-bold opacity-80 truncate">{p.icon} {p.name.split(' ')[0]}</div>
                  <div className="text-base font-black font-mono mt-0.5">{p.score}/100</div>
                </button>
              );
            })}
          </div>

          {summary.outlierStock && dom && (
            <div className="p-3 rounded-xl bg-amber-50/80 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 text-amber-900 dark:text-amber-200 text-[11px]">
              ⚠️ <b>Mã lệch chuẩn nhất:</b>{' '}
              <button
                type="button"
                onClick={() => onSelectSymbolModal && onSelectSymbolModal(summary.outlierStock.symbol)}
                className="font-black underline cursor-pointer"
              >
                {summary.outlierStock.symbol}
              </button>{' '}
              chỉ đạt <b>{summary.outlierStock.scores[dom.id]}/100</b> theo tiêu chuẩn {dom.name} (chiếm {summary.outlierStock.weightPct}% danh mục).
            </div>
          )}
        </div>
      </div>

      {/* Bảng Điểm 4 Triết Lý Từng Mã */}
      <div className="overflow-x-auto rounded-2xl border border-gray-100 dark:border-slate-800">
        <table className="w-full text-xs text-left">
          <thead className="bg-gray-50 dark:bg-slate-950 text-gray-500 dark:text-slate-400 uppercase text-[10px] font-bold border-b border-gray-100 dark:border-slate-800">
            <tr>
              <th className="px-4 py-3">Mã CP</th>
              <th className="px-3 py-3 text-right">Tỷ trọng</th>
              <th className="px-3 py-3 text-center">🏰 Buffett</th>
              <th className="px-3 py-3 text-center">🛡️ Graham</th>
              <th className="px-3 py-3 text-center">🌱 Lynch</th>
              <th className="px-3 py-3 text-center">🚀 CANSLIM</th>
              <th className="px-4 py-3 text-right">Hợp trường phái nhất</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100 dark:divide-slate-800 bg-white dark:bg-slate-900">
            {sortedItems.map(item => {
              const color = getStockColor(item.symbol);
              return (
                <tr key={item.symbol} className="hover:bg-indigo-50/20 dark:hover:bg-slate-800/40">
                  <td className="px-4 py-2.5 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => onSelectSymbolModal && onSelectSymbolModal(item.symbol)}
                      className="inline-flex items-center px-2 py-0.5 rounded-lg font-black border cursor-pointer"
                      style={{ backgroundColor: `${color}15`, borderColor: `${color}40`, color }}
                    >
                      {item.symbol}
                    </button>
                    <span className="text-[10px] text-gray-400 ml-2">{item.sector}</span>
                  </td>
                  <td className="px-3 py-2.5 text-right font-bold text-gray-800 dark:text-slate-200">
                    {item.weightPct}%
                  </td>
                  {['buffett', 'graham', 'lynch', 'canslim'].map(pid => {
                    const sc = item.scores[pid];
                    const checks = item.details[pid]?.checks || [];
                    const tooltipText = checks.map(c => `${c.passed ? '✅' : '❌'} ${c.label}`).join('\n');
                    return (
                      <td key={pid} className="px-3 py-2.5 text-center" title={tooltipText}>
                        <span className={`inline-block min-w-[44px] font-mono font-black text-[11px] px-2 py-0.5 rounded-lg border ${scoreColorClass(sc)}`}>
                          {sc}
                        </span>
                      </td>
                    );
                  })}
                  <td className="px-4 py-2.5 text-right font-bold text-indigo-600 dark:text-indigo-400 whitespace-nowrap">
                    {item.bestPhilosophyName}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
