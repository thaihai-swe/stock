import { useEffect, useMemo, useState } from 'react';
import { fetchStockFinancials } from '../../utils/api.js';
import { fmtMoney, getStockColor, plColor } from '../../utils/format.js';
import { computePortfolioMoneyFlowRadar } from '../../utils/portfolioIntelligence.js';

function flowBadgeStyle(signal) {
  switch (signal) {
    case 'strong_accumulation':
      return 'bg-emerald-600 text-white border-emerald-600';
    case 'accumulation':
      return 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/50';
    case 'strong_distribution':
      return 'bg-rose-600 text-white border-rose-600';
    case 'distribution':
      return 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800/50';
    default:
      return 'bg-gray-100 dark:bg-slate-800 text-gray-600 dark:text-slate-300 border-gray-200 dark:border-slate-700';
  }
}

export default function PortfolioMoneyFlowRadarCard({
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
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (activePortfolio.length === 0) return;
    let isMounted = true;
    setLoading(true);

    Promise.allSettled(
      activePortfolio.map(p =>
        fetchStockFinancials(p.symbol).then(res => ({ sym: p.symbol.toUpperCase(), res }))
      )
    )
      .then(results => {
        if (!isMounted) return;
        const map = {};
        results.forEach(r => {
          if (r.status === 'fulfilled' && r.value?.res) {
            map[r.value.sym] = r.value.res;
          }
        });
        setFinancialsBySymbol(map);
      })
      .finally(() => {
        if (isMounted) setLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [symbolsKey]);

  const radar = useMemo(() => {
    return computePortfolioMoneyFlowRadar({
      portfolio: activePortfolio,
      marketPrices,
      financialsBySymbol,
      fundamentalsMap,
    });
  }, [activePortfolio, marketPrices, financialsBySymbol, fundamentalsMap]);

  if (activePortfolio.length === 0) {
    return (
      <div className="py-12 text-center text-gray-400 dark:text-slate-500 text-xs">
        <span className="text-3xl block mb-2">📡</span>
        <p className="font-bold text-gray-700 dark:text-slate-300">Chưa có cổ phiếu đang nắm giữ</p>
        <p className="mt-1">Thêm cổ phiếu vào danh mục để quét Radar dòng tiền lớn (CMF, OBV, POC, Wyckoff).</p>
      </div>
    );
  }

  const { items, summary } = radar;
  const verdictStyle =
    summary.verdictTone === 'good'
      ? 'bg-emerald-50/80 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800/60 text-emerald-900 dark:text-emerald-200'
      : summary.verdictTone === 'danger'
      ? 'bg-rose-50/80 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800/60 text-rose-900 dark:text-rose-200'
      : 'bg-indigo-50/70 dark:bg-indigo-950/30 border-indigo-200 dark:border-indigo-800/50 text-indigo-900 dark:text-indigo-200';

  return (
    <div className="space-y-4">
      {/* Banner Nhận định Dòng Tiền */}
      <div className={`p-3.5 sm:p-4 rounded-2xl border text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${verdictStyle}`}>
        <div className="flex items-start gap-2.5">
          <span className="text-lg shrink-0">📡</span>
          <div>
            <span className="font-extrabold block">Radar Dòng Tiền Lớn &amp; Cấu Trúc Khớp Lệnh (Market Profile)</span>
            <p className="mt-0.5 leading-relaxed opacity-90">
              {loading ? 'Đang quét dữ liệu CMF, OBV, POC & Wyckoff cho toàn danh mục...' : summary.verdict}
            </p>
          </div>
        </div>
        <span className="text-[10px] font-bold px-2.5 py-1 rounded-full bg-white/70 dark:bg-slate-900/70 border border-current/15 shrink-0 self-start sm:self-center">
          Phủ sóng: {summary.coveragePct}% vốn
        </span>
      </div>

      {/* 4 Thẻ KPI Dòng Tiền */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
        <div className="p-3.5 rounded-2xl bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-100 dark:border-emerald-900/50">
          <span className="text-[10px] uppercase font-bold text-emerald-700 dark:text-emerald-400 block">
            Vốn đang Tích lũy
          </span>
          <span className="text-xl font-black text-emerald-700 dark:text-emerald-300 mt-1 block font-mono">
            {summary.accumulationWeightPct}%
          </span>
          <span className="text-[10px] text-gray-500 dark:text-slate-400">
            CMF danh mục: <b className="font-mono">{summary.portfolioCmf !== null ? summary.portfolioCmf : '—'}</b>
          </span>
        </div>

        <div className="p-3.5 rounded-2xl bg-rose-50/50 dark:bg-rose-950/20 border border-rose-100 dark:border-rose-900/50">
          <span className="text-[10px] uppercase font-bold text-rose-700 dark:text-rose-400 block">
            Vốn chịu áp lực Phân phối
          </span>
          <span className="text-xl font-black text-rose-600 dark:text-rose-400 mt-1 block font-mono">
            {summary.distributionWeightPct}%
          </span>
          <span className="text-[10px] text-gray-500 dark:text-slate-400">
            Cân bằng: <b>{summary.neutralWeightPct}%</b>
          </span>
        </div>

        <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-gray-100 dark:border-slate-800">
          <span className="text-[10px] uppercase font-bold text-gray-400 block">
            Vị thế so với vùng POC
          </span>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-base font-black text-emerald-600 dark:text-emerald-400">
              {summary.abovePocCount} trên
            </span>
            <span className="text-gray-300">/</span>
            <span className="text-base font-black text-rose-500">
              {summary.belowPocCount} dưới
            </span>
          </div>
          <span className="text-[10px] text-gray-400 block">Trên POC = có nền thanh khoản đỡ</span>
        </div>

        <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-gray-100 dark:border-slate-800">
          <span className="text-[10px] uppercase font-bold text-gray-400 block">
            Cảnh báo Wyckoff
          </span>
          <span className={`text-xl font-black mt-1 block font-mono ${summary.wyckoffAlertsCount > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
            {summary.wyckoffAlertsCount} mã
          </span>
          <span className="text-[10px] text-gray-400 block">
            {summary.wyckoffAlertsCount > 0 ? 'Phát hiện Nỗ lực không kết quả' : 'Chưa thấy phân kỳ bất thường'}
          </span>
        </div>
      </div>

      {/* Bảng Radar Dòng Tiền Từng Mã */}
      <div className="overflow-x-auto rounded-2xl border border-gray-100 dark:border-slate-800">
        <table className="w-full text-xs text-left">
          <thead className="bg-gray-50 dark:bg-slate-950 text-gray-500 dark:text-slate-400 uppercase text-[10px] font-bold border-b border-gray-100 dark:border-slate-800">
            <tr>
              <th className="px-4 py-3">Mã CP</th>
              <th className="px-3 py-3 text-right">Tỷ trọng</th>
              <th className="px-3 py-3 text-center">Tín hiệu dòng tiền</th>
              <th className="px-3 py-3 text-right" title="Chaikin Money Flow (>0.05: Tích lũy, <-0.05: Phân phối)">CMF</th>
              <th className="px-3 py-3 text-center">OBV</th>
              <th className="px-3 py-3 text-right" title="Khoảng cách từ thị giá tới Point of Control (vùng giá khớp nhiều nhất)">Giá vs POC</th>
              <th className="px-3 py-3 text-right" title="Rủi ro giảm tối đa 1 phiên (Value at Risk 95%)">VaR 95%</th>
              <th className="px-4 py-3 text-left">Hình thái thị trường</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100 dark:divide-slate-800 bg-white dark:bg-slate-900">
            {items.map(item => {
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
                    {item.wyckoffAlert && (
                      <span
                        className="ml-1.5 text-[10px] px-1.5 py-0.2 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 font-bold"
                        title="Cảnh báo Wyckoff: Khối lượng lớn nhưng giá không tiến triển tương ứng"
                      >
                        ⚠️ Wyckoff
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-2.5 text-right font-bold text-gray-800 dark:text-slate-200">
                    {item.weightPct}%
                  </td>
                  <td className="px-3 py-2.5 text-center whitespace-nowrap">
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${flowBadgeStyle(item.flowSignal)}`}>
                      {item.flowLabel}
                    </span>
                  </td>
                  <td className={`px-3 py-2.5 text-right font-mono font-bold ${item.cmf !== null ? plColor(item.cmf) : 'text-gray-300'}`}>
                    {item.cmf !== null ? (item.cmf >= 0 ? `+${item.cmf}` : item.cmf) : '—'}
                  </td>
                  <td className="px-3 py-2.5 text-center text-[11px] font-bold">
                    {item.obvTrend === 'BULLISH_FLOW' ? (
                      <span className="text-emerald-600 dark:text-emerald-400">▲ Vào</span>
                    ) : item.obvTrend === 'BEARISH_FLOW' ? (
                      <span className="text-rose-500">▼ Ra</span>
                    ) : (
                      <span className="text-gray-400">—</span>
                    )}
                  </td>
                  <td className="px-3 py-2.5 text-right whitespace-nowrap">
                    {item.distToPocPct !== null ? (
                      <div>
                        <span className={`font-mono font-bold ${plColor(item.distToPocPct)}`}>
                          {item.distToPocPct >= 0 ? '+' : ''}{item.distToPocPct}%
                        </span>
                        <div className="text-[10px] text-gray-400">POC {fmtMoney(item.pocPrice)}đ</div>
                      </div>
                    ) : (
                      <span className="text-gray-300 dark:text-slate-600">—</span>
                    )}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono text-rose-500 font-semibold">
                    {item.var95 !== null ? `-${item.var95}%` : '—'}
                  </td>
                  <td className="px-4 py-2.5 text-[11px] text-gray-500 dark:text-slate-400 max-w-[200px] truncate" title={item.archetypeName}>
                    {item.archetypeName || '—'}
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
