import { useEffect, useMemo, useState } from 'react';
import { fetchDnseOhlc, fetchFundamentals } from '../../utils/api.js';
import { getStockColor, plColor } from '../../utils/format.js';
import {
  computeRelativeStrengthRanking,
  computeVnindexHorizonReturns,
} from '../../utils/portfolioXRay.js';

function rsBadgeStyle(tier) {
  switch (tier) {
    case 'leader':
      return 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/50';
    case 'outperform':
      return 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800/50';
    case 'neutral':
      return 'bg-gray-100 dark:bg-slate-800 text-gray-600 dark:text-slate-300 border-gray-200 dark:border-slate-700';
    case 'laggard':
      return 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800/50';
    default:
      return 'bg-gray-50 dark:bg-slate-800 text-gray-400 border-gray-200 dark:border-slate-700';
  }
}

export default function RelativeStrengthRankingCard({
  portfolio = [],
  watchlist = [],
  marketPrices = {},
  fundamentalsMap = {},
  onSelectSymbolModal,
}) {
  const [includeWatchlist, setIncludeWatchlist] = useState(false);
  const [extraFundamentals, setExtraFundamentals] = useState({});
  const [vnindexOhlc, setVnindexOhlc] = useState(null);
  const [loadingVn, setLoadingVn] = useState(false);

  // Tải 1 năm nến ngày VN-Index từ DNSE để tính chuẩn 1M / 3M / 6M / 1Y
  useEffect(() => {
    let isMounted = true;
    setLoadingVn(true);
    const nowSec = Math.floor(Date.now() / 1000);
    const fromSec = nowSec - (390 * 86400);

    fetchDnseOhlc({
      symbol: 'VNINDEX',
      resolution: '1D',
      from: String(fromSec),
      to: String(nowSec),
    })
      .then((res) => {
        if (!isMounted) return;
        setVnindexOhlc(res?.data || res || null);
      })
      .catch(() => {})
      .finally(() => {
        if (isMounted) setLoadingVn(false);
      });

    return () => {
      isMounted = false;
    };
  }, []);

  // Nếu bật Watchlist, tải thêm fundamentals cho các mã Watchlist chưa có trong fundamentalsMap
  useEffect(() => {
    if (!includeWatchlist || !watchlist.length) return;
    const missing = watchlist
      .map(w => w.symbol?.toUpperCase())
      .filter(sym => sym && !fundamentalsMap[sym] && !extraFundamentals[sym]);
    if (missing.length === 0) return;

    let isMounted = true;
    fetchFundamentals(missing, false)
      .then((map) => {
        if (isMounted && map) {
          setExtraFundamentals(prev => ({ ...prev, ...map }));
        }
      })
      .catch(() => {});
    return () => {
      isMounted = false;
    };
  }, [includeWatchlist, watchlist, fundamentalsMap, extraFundamentals]);

  const mergedFundamentals = useMemo(
    () => ({ ...extraFundamentals, ...fundamentalsMap }),
    [extraFundamentals, fundamentalsMap]
  );

  const vnindexReturns = useMemo(
    () => computeVnindexHorizonReturns(vnindexOhlc),
    [vnindexOhlc]
  );

  const rsData = useMemo(() => {
    return computeRelativeStrengthRanking({
      portfolio,
      watchlist,
      marketPrices,
      fundamentalsMap: mergedFundamentals,
      vnindexReturns,
      includeWatchlist,
    });
  }, [portfolio, watchlist, marketPrices, mergedFundamentals, vnindexReturns, includeWatchlist]);

  const { items, summary } = rsData;

  if (items.length === 0) {
    return (
      <div className="py-12 text-center text-gray-400 dark:text-slate-500 text-xs">
        <span className="text-3xl block mb-2">⚡</span>
        <p className="font-bold text-gray-700 dark:text-slate-300">Chưa có cổ phiếu để chấm điểm sức mạnh tương đối</p>
        <p className="mt-1">Thêm cổ phiếu vào Danh mục hoặc Watchlist để so sánh sức mạnh giá với VN-Index.</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Header & Thanh VN-Index Benchmark 4 Khung Thời Gian */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 bg-gray-50/80 dark:bg-slate-800/40 p-3.5 rounded-2xl border border-gray-100 dark:border-slate-800 text-xs">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="font-extrabold text-gray-700 dark:text-slate-200 flex items-center gap-1">
            <span>🏛️</span> VN-Index chuẩn:
          </span>
          {loadingVn ? (
            <span className="text-[11px] text-gray-400 animate-pulse">Đang đồng bộ...</span>
          ) : (
            <div className="flex items-center gap-1.5 flex-wrap font-mono text-[11px]">
              {[
                { label: '1M', val: vnindexReturns.m1 },
                { label: '3M', val: vnindexReturns.m3 },
                { label: '6M', val: vnindexReturns.m6 },
                { label: '1Y', val: vnindexReturns.y1 },
              ].map(h => (
                <span
                  key={h.label}
                  className="px-2 py-0.5 rounded-lg bg-white dark:bg-slate-900 border border-gray-200/80 dark:border-slate-700 font-bold"
                >
                  <span className="text-gray-400 mr-1">{h.label}:</span>
                  <span className={plColor(h.val)}>{h.val >= 0 ? '+' : ''}{h.val}%</span>
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Toggle Watchlist */}
        {watchlist.length > 0 && (
          <label className="inline-flex items-center gap-2 text-[11px] font-bold text-gray-600 dark:text-slate-300 cursor-pointer shrink-0">
            <input
              type="checkbox"
              checked={includeWatchlist}
              onChange={e => setIncludeWatchlist(e.target.checked)}
              className="rounded border-gray-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
            />
            <span>Gồm cả Watchlist ({watchlist.length} mã)</span>
          </label>
        )}
      </div>

      {/* 3 Thẻ Tóm Tắt Nhanh */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
        <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-gray-100 dark:border-slate-800">
          <span className="text-[10px] uppercase font-bold text-gray-400 block">Điểm RS Trung Bình</span>
          <div className="flex items-baseline gap-2 mt-1">
            <span className="text-xl font-black text-indigo-600 dark:text-indigo-400 font-mono">
              {summary.avgRsScore ?? '—'}/99
            </span>
            <span className="text-[11px] text-gray-400">(50 = bằng VN-Index)</span>
          </div>
        </div>

        <div className="p-3.5 rounded-2xl bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-100 dark:border-emerald-900/50">
          <span className="text-[10px] uppercase font-bold text-emerald-700 dark:text-emerald-400 block">
            🚀 Mã Dẫn Dắt (Outperform)
          </span>
          <div className="mt-1 flex items-baseline justify-between">
            <span className="text-xl font-black text-emerald-700 dark:text-emerald-300">
              {summary.leadersCount} / {summary.totalCount} mã
            </span>
            {summary.topLeader && (
              <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                Top 1: {summary.topLeader.symbol} (RS {summary.topLeader.rsScore})
              </span>
            )}
          </div>
        </div>

        <div className="p-3.5 rounded-2xl bg-rose-50/50 dark:bg-rose-950/20 border border-rose-100 dark:border-rose-900/50">
          <span className="text-[10px] uppercase font-bold text-rose-700 dark:text-rose-400 block">
            📉 Mã Suy Yếu (Underperform)
          </span>
          <div className="mt-1 flex items-baseline justify-between">
            <span className="text-xl font-black text-rose-600 dark:text-rose-400">
              {summary.laggardsCount} mã
            </span>
            {summary.weakestStock && (
              <span className="text-[11px] font-bold text-rose-600 dark:text-rose-400">
                Yếu nhất: {summary.weakestStock.symbol} (RS {summary.weakestStock.rsScore})
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Bảng Xếp Hạng Sức Mạnh Tương Đối */}
      <div className="overflow-x-auto rounded-2xl border border-gray-100 dark:border-slate-800">
        <table className="w-full text-xs text-left">
          <thead className="bg-gray-50 dark:bg-slate-950 text-gray-500 dark:text-slate-400 uppercase text-[10px] font-bold border-b border-gray-100 dark:border-slate-800">
            <tr>
              <th className="px-4 py-3">Mã CP</th>
              <th className="px-3 py-3 text-center">RS Score</th>
              <th className="px-3 py-3 text-right" title="Chênh lệch hiệu suất 1 tháng so với VN-Index">α 1M</th>
              <th className="px-3 py-3 text-right" title="Chênh lệch hiệu suất 3 tháng so với VN-Index">α 3M</th>
              <th className="px-3 py-3 text-right" title="Chênh lệch hiệu suất 6 tháng so với VN-Index">α 6M</th>
              <th className="px-3 py-3 text-right" title="Chênh lệch hiệu suất 1 năm so với VN-Index">α 1Y</th>
              <th className="px-3 py-3 text-right">Vị thế 52W</th>
              <th className="px-4 py-3 text-right">Phân loại</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100 dark:divide-slate-800 bg-white dark:bg-slate-900">
            {items.map(item => {
              const color = getStockColor(item.symbol);
              return (
                <tr key={item.symbol} className="hover:bg-indigo-50/20 dark:hover:bg-slate-800/40">
                  <td className="px-4 py-2.5 whitespace-nowrap">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onSelectSymbolModal && onSelectSymbolModal(item.symbol)}
                        className="inline-flex items-center px-2 py-0.5 rounded-lg font-black border cursor-pointer"
                        style={{ backgroundColor: `${color}15`, borderColor: `${color}40`, color }}
                      >
                        {item.symbol}
                      </button>
                      {!item.isHolding && (
                        <span className="text-[9px] font-bold px-1.5 py-0.2 rounded-full bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800/50">
                          Watch
                        </span>
                      )}
                    </div>
                  </td>

                  <td className="px-3 py-2.5 text-center">
                    {item.rsScore !== null ? (
                      <div className="inline-flex flex-col items-center min-w-[54px]">
                        <span className={`font-mono font-black text-sm ${
                          item.rsScore >= 65
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : item.rsScore < 42
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-indigo-600 dark:text-indigo-400'
                        }`}>
                          {item.rsScore}
                        </span>
                        <div className="w-12 h-1.5 bg-gray-100 dark:bg-slate-800 rounded-full overflow-hidden mt-0.5">
                          <div
                            className={`h-full rounded-full ${
                              item.rsScore >= 65 ? 'bg-emerald-500' : item.rsScore < 42 ? 'bg-rose-500' : 'bg-indigo-500'
                            }`}
                            style={{ width: `${item.rsScore}%` }}
                          />
                        </div>
                      </div>
                    ) : (
                      <span className="text-gray-300 dark:text-slate-600">—</span>
                    )}
                  </td>

                  {['m1', 'm3', 'm6', 'y1'].map(hKey => {
                    const aVal = item.alpha[hKey];
                    const rVal = item.returns[hKey];
                    return (
                      <td
                        key={hKey}
                        className="px-3 py-2.5 text-right font-mono"
                        title={rVal !== null ? `Lợi suất ${item.symbol}: ${rVal >= 0 ? '+' : ''}${rVal}% | VN-Index: ${vnindexReturns[hKey] >= 0 ? '+' : ''}${vnindexReturns[hKey]}%` : ''}
                      >
                        {aVal !== null ? (
                          <span className={`font-bold ${plColor(aVal)}`}>
                            {aVal >= 0 ? '+' : ''}{aVal}%
                          </span>
                        ) : (
                          <span className="text-gray-300 dark:text-slate-600">—</span>
                        )}
                      </td>
                    );
                  })}

                  <td className="px-3 py-2.5 text-right font-mono text-gray-600 dark:text-slate-300">
                    {item.range52wPercent !== null ? `${item.range52wPercent}%` : '—'}
                  </td>

                  <td className="px-4 py-2.5 text-right whitespace-nowrap">
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${rsBadgeStyle(item.tier)}`}>
                      {item.tierLabel}
                    </span>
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
