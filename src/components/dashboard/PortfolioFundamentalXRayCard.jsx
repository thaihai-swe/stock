import { useEffect, useMemo, useState } from 'react';
import { fetchValuationMacro } from '../../utils/api.js';
import { fmtMoney, getStockColor, plColor } from '../../utils/format.js';
import { computePortfolioFundamentalXRay } from '../../utils/portfolioXRay.js';

export default function PortfolioFundamentalXRayCard({
  portfolio = [],
  marketPrices = {},
  fundamentalsMap = {},
  onSelectSymbolModal,
}) {
  const [vnindexBenchmark, setVnindexBenchmark] = useState(null);

  useEffect(() => {
    let isMounted = true;
    fetchValuationMacro()
      .then((res) => {
        if (!isMounted) return;
        const mi = res?.marketIndex;
        if (mi) {
          setVnindexBenchmark({
            pe: mi.currentPE,
            pb: mi.currentPB,
            roe: mi.derivedMetrics?.roeProxy,
          });
        }
      })
      .catch(() => {});
    return () => {
      isMounted = false;
    };
  }, []);

  const xray = useMemo(() => {
    return computePortfolioFundamentalXRay({
      portfolio,
      marketPrices,
      fundamentalsMap,
      vnindexBenchmark,
    });
  }, [portfolio, marketPrices, fundamentalsMap, vnindexBenchmark]);

  const { items, summary } = xray;

  if (items.length === 0) {
    return (
      <div className="py-12 text-center text-gray-400 dark:text-slate-500 text-xs">
        <span className="text-3xl block mb-2">🔬</span>
        <p className="font-bold text-gray-700 dark:text-slate-300">Chưa có cổ phiếu đang nắm giữ</p>
        <p className="mt-1">Thêm cổ phiếu vào danh mục để quét X-Ray chỉ số cơ bản (P/E, P/B, ROE, MoS) so với VN-Index.</p>
      </div>
    );
  }

  const verdictStyle =
    summary.verdictTone === 'good'
      ? 'bg-emerald-50/80 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800/60 text-emerald-900 dark:text-emerald-200'
      : summary.verdictTone === 'warning'
      ? 'bg-amber-50/80 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800/60 text-amber-900 dark:text-amber-200'
      : 'bg-indigo-50/70 dark:bg-indigo-950/30 border-indigo-200 dark:border-indigo-800/50 text-indigo-900 dark:text-indigo-200';

  return (
    <div className="space-y-4">
      {/* Banner Nhận định X-Ray Toàn Danh Mục */}
      <div className={`p-3.5 sm:p-4 rounded-2xl border text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${verdictStyle}`}>
        <div className="flex items-start gap-2.5">
          <span className="text-lg shrink-0">🔬</span>
          <div>
            <span className="font-extrabold block">Chẩn đoán X-Ray Cơ Bản Danh Mục vs VN-Index</span>
            <p className="mt-0.5 leading-relaxed opacity-90">{summary.verdict}</p>
          </div>
        </div>
        <span className="text-[10px] font-bold px-2.5 py-1 rounded-full bg-white/70 dark:bg-slate-900/70 border border-current/15 shrink-0 self-start sm:self-center">
          Độ phủ dữ liệu: {summary.coveragePct}% vốn
        </span>
      </div>

      {/* 5 Chỉ Số Gia Quyền Cốt Lõi Đối Chiếu VN-Index */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 text-xs">
        {/* P/E Danh mục (Harmonic Mean) */}
        <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-gray-100 dark:border-slate-800">
          <span className="text-[10px] uppercase font-bold text-gray-400 block">P/E Danh Mục</span>
          <span className="text-lg font-black text-gray-900 dark:text-slate-100 mt-1 block font-mono">
            {summary.portfolioPE !== null ? `${summary.portfolioPE}x` : '—'}
          </span>
          <span className="text-[11px] block mt-0.5 text-gray-400">
            VN-Index: <b>{summary.benchmark.pe}x</b>{' '}
            {summary.peVsVnindexPct !== null && (
              <span className={`font-bold ${summary.peVsVnindexPct <= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}`}>
                ({summary.peVsVnindexPct > 0 ? '+' : ''}{summary.peVsVnindexPct}%)
              </span>
            )}
          </span>
        </div>

        {/* P/B Danh mục */}
        <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-gray-100 dark:border-slate-800">
          <span className="text-[10px] uppercase font-bold text-gray-400 block">P/B Danh Mục</span>
          <span className="text-lg font-black text-gray-900 dark:text-slate-100 mt-1 block font-mono">
            {summary.portfolioPB !== null ? `${summary.portfolioPB}x` : '—'}
          </span>
          <span className="text-[11px] block mt-0.5 text-gray-400">
            VN-Index: <b>{summary.benchmark.pb}x</b>{' '}
            {summary.pbVsVnindexPct !== null && (
              <span className={`font-bold ${summary.pbVsVnindexPct <= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}`}>
                ({summary.pbVsVnindexPct > 0 ? '+' : ''}{summary.pbVsVnindexPct}%)
              </span>
            )}
          </span>
        </div>

        {/* ROE Bình quân */}
        <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-gray-100 dark:border-slate-800">
          <span className="text-[10px] uppercase font-bold text-gray-400 block">ROE Gia Quyền</span>
          <span className="text-lg font-black text-indigo-600 dark:text-indigo-400 mt-1 block font-mono">
            {summary.portfolioROE !== null ? `${summary.portfolioROE}%` : '—'}
          </span>
          <span className="text-[11px] block mt-0.5 text-gray-400">
            VN-Index: <b>{summary.benchmark.roe}%</b>{' '}
            {summary.roeVsVnindexPts !== null && (
              <span className={`font-bold ${summary.roeVsVnindexPts >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'}`}>
                ({summary.roeVsVnindexPts >= 0 ? '+' : ''}{summary.roeVsVnindexPts}%)
              </span>
            )}
          </span>
        </div>

        {/* Biên an toàn MoS */}
        <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-gray-100 dark:border-slate-800">
          <span className="text-[10px] uppercase font-bold text-gray-400 block">Biên An Toàn (MoS)</span>
          <span className={`text-lg font-black mt-1 block font-mono ${summary.portfolioMoS !== null ? plColor(summary.portfolioMoS) : 'text-gray-400'}`}>
            {summary.portfolioMoS !== null ? `${summary.portfolioMoS >= 0 ? '+' : ''}${summary.portfolioMoS}%` : '—'}
          </span>
          <span className="text-[11px] text-gray-400 block mt-0.5">
            Vùng rẻ: <b className="text-emerald-600 dark:text-emerald-400">{summary.zoneBreakdown.cheapPct}%</b> vốn
          </span>
        </div>

        {/* Cổ tức & Điểm 3 tầng */}
        <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-gray-100 dark:border-slate-800 col-span-2 sm:col-span-1">
          <span className="text-[10px] uppercase font-bold text-gray-400 block">Cổ Tức &amp; Điểm Chất Lượng</span>
          <div className="flex items-baseline gap-2 mt-1">
            <span className="text-lg font-black text-amber-600 dark:text-amber-400 font-mono">
              {summary.portfolioDivYield !== null ? `${summary.portfolioDivYield}%` : '—'}
            </span>
            {summary.portfolioScore !== null && (
              <span className="text-xs font-extrabold text-indigo-600 dark:text-indigo-400">
                · {summary.portfolioScore}/10đ
              </span>
            )}
          </div>
          <span className="text-[11px] text-gray-400 block mt-0.5">
            Tỷ suất cổ tức gia quyền
          </span>
        </div>
      </div>

      {/* Thanh phân bổ 3 vùng định giá của danh mục */}
      {(summary.zoneBreakdown.cheapPct + summary.zoneBreakdown.fairPct + summary.zoneBreakdown.expensivePct) > 0 && (
        <div className="bg-gray-50/80 dark:bg-slate-800/40 p-3.5 rounded-2xl border border-gray-100 dark:border-slate-800 space-y-2 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <span className="font-bold text-gray-700 dark:text-slate-200">Phân bổ vốn theo Vùng Định Giá (MoS):</span>
            <div className="flex items-center gap-3 flex-wrap">
              <span className="text-emerald-600 dark:text-emerald-400 font-bold">● Rẻ (MoS ≥ 15%): {summary.zoneBreakdown.cheapPct}%</span>
              <span className="text-indigo-600 dark:text-indigo-400 font-bold">● Hợp lý: {summary.zoneBreakdown.fairPct}%</span>
              <span className="text-rose-500 font-bold">● Đắt (MoS &lt; -10%): {summary.zoneBreakdown.expensivePct}%</span>
            </div>
          </div>
          <div className="h-2.5 w-full rounded-full overflow-hidden flex bg-gray-200 dark:bg-slate-700">
            <div className="bg-emerald-500 h-full" style={{ width: `${summary.zoneBreakdown.cheapPct}%` }} />
            <div className="bg-indigo-500 h-full" style={{ width: `${summary.zoneBreakdown.fairPct}%` }} />
            <div className="bg-rose-500 h-full" style={{ width: `${summary.zoneBreakdown.expensivePct}%` }} />
          </div>
        </div>
      )}

      {/* Bảng X-Ray từng mã cổ phiếu */}
      <div className="overflow-x-auto rounded-2xl border border-gray-100 dark:border-slate-800">
        <table className="w-full text-xs text-left">
          <thead className="bg-gray-50 dark:bg-slate-950 text-gray-500 dark:text-slate-400 uppercase text-[10px] font-bold border-b border-gray-100 dark:border-slate-800">
            <tr>
              <th className="px-4 py-3">Mã CP</th>
              <th className="px-3 py-3 text-right">Tỷ trọng</th>
              <th className="px-3 py-3 text-right">P/E</th>
              <th className="px-3 py-3 text-right">P/B</th>
              <th className="px-3 py-3 text-right">ROE</th>
              <th className="px-3 py-3 text-right">Cổ tức</th>
              <th className="px-3 py-3 text-right">Biên An Toàn (MoS)</th>
              <th className="px-4 py-3 text-right">Điểm 3 tầng</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100 dark:divide-slate-800 bg-white dark:bg-slate-900">
            {items.map(item => {
              const color = getStockColor(item.symbol);
              return (
                <tr key={item.symbol} className="hover:bg-indigo-50/20 dark:hover:bg-slate-800/40">
                  <td className="px-4 py-2.5">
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
                    <div className="text-[10px] font-normal text-gray-400">{fmtMoney(item.value)}đ</div>
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono font-bold text-gray-700 dark:text-slate-300">
                    {item.pe !== null ? `${item.pe}x` : '—'}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono text-gray-700 dark:text-slate-300">
                    {item.pb !== null ? `${item.pb}x` : '—'}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono font-bold text-indigo-600 dark:text-indigo-400">
                    {item.roe !== null ? `${item.roe}%` : '—'}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono text-amber-600 dark:text-amber-400 font-semibold">
                    {item.divYield > 0 ? `${item.divYield}%` : '—'}
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    {item.marginOfSafety !== null ? (
                      <span className={`font-mono font-black ${plColor(item.marginOfSafety)}`}>
                        {item.marginOfSafety >= 0 ? '+' : ''}{item.marginOfSafety}%
                      </span>
                    ) : (
                      <span className="text-gray-300 dark:text-slate-600">—</span>
                    )}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono font-extrabold text-gray-800 dark:text-slate-200">
                    {item.compositeScore !== null ? `${item.compositeScore}/10` : '—'}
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
