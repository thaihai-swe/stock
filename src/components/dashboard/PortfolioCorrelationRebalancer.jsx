import { useEffect, useMemo, useState } from 'react';
import { fetchDnseOhlc } from '../../utils/api.js';
import { fmtMoney, getStockColor } from '../../utils/format.js';
import {
  buildTargetWeightPreset,
  computeCorrelationMatrix,
  computeRebalancePlan,
} from '../../utils/portfolioOptimizer.js';
import AiCopilotCard from '../common/AiCopilotCard.jsx';

function getCorrCellStyle(r, isDiag) {
  if (isDiag) {
    return 'bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 font-bold';
  }
  if (r >= 0.8) {
    return 'bg-rose-500/85 text-white font-black';
  }
  if (r >= 0.65) {
    return 'bg-rose-200/90 dark:bg-rose-900/70 text-rose-900 dark:text-rose-200 font-extrabold';
  }
  if (r >= 0.4) {
    return 'bg-amber-100/90 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 font-bold';
  }
  if (r >= 0.15) {
    return 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 font-semibold';
  }
  return 'bg-teal-100/90 dark:bg-teal-950/70 text-teal-800 dark:text-teal-200 font-extrabold';
}

export default function PortfolioCorrelationRebalancer({
  portfolio = [],
  marketPrices = {},
  fundamentalsMap = {},
  cashBalance = 0,
  onSelectSymbolModal,
  onNavigateBuy,
  onNavigateSell,
}) {
  const activePortfolio = useMemo(
    () => portfolio.filter(p => p && p.symbol && p.totalQty > 0),
    [portfolio]
  );
  const symbolsKey = activePortfolio.map(p => p.symbol).sort().join(',');

  const [subView, setSubView] = useState('rebalancer'); // 'rebalancer' | 'correlation'
  const [ohlcBySymbol, setOhlcBySymbol] = useState({});
  const [loadingOhlc, setLoadingOhlc] = useState(false);

  // State cho Rebalancer
  const [targetWeights, setTargetWeights] = useState({});
  const [extraCashInput, setExtraCashInput] = useState('0');
  const [activePreset, setActivePreset] = useState('equal');

  // Tải 6 tháng nến ngày DNSE cho các mã đang nắm giữ để tính Ma trận tương quan & Biến động thực
  useEffect(() => {
    if (activePortfolio.length === 0) return;
    let isMounted = true;
    setLoadingOhlc(true);

    const nowSec = Math.floor(Date.now() / 1000);
    const fromSec = nowSec - (180 * 86400); // ~6 tháng (~125 phiên)
    const targetSymbols = activePortfolio.slice(0, 15).map(p => p.symbol);

    Promise.allSettled(
      targetSymbols.map(sym =>
        fetchDnseOhlc({
          symbol: sym,
          resolution: '1D',
          from: String(fromSec),
          to: String(nowSec),
        }).then(res => ({ sym, res }))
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
        setOhlcBySymbol(map);
      })
      .finally(() => {
        if (isMounted) setLoadingOhlc(false);
      });

    return () => {
      isMounted = false;
    };
  }, [symbolsKey]);

  // Tính Ma trận Tương quan & Độ biến động năm hóa
  const corrResult = useMemo(() => {
    return computeCorrelationMatrix(
      activePortfolio.map(p => p.symbol),
      ohlcBySymbol,
      fundamentalsMap
    );
  }, [activePortfolio, ohlcBySymbol, fundamentalsMap]);

  // Khởi tạo tỷ trọng mục tiêu khi danh mục thay đổi
  useEffect(() => {
    if (activePortfolio.length === 0) return;
    setTargetWeights(prev => {
      const hasAll = activePortfolio.every(p => prev[p.symbol] !== undefined);
      if (hasAll && Object.keys(prev).length === activePortfolio.length) return prev;
      return buildTargetWeightPreset(activePortfolio, marketPrices, 'equal', corrResult.volatilities);
    });
  }, [symbolsKey]);

  const applyPreset = (presetId) => {
    setActivePreset(presetId);
    setTargetWeights(buildTargetWeightPreset(activePortfolio, marketPrices, presetId, corrResult.volatilities));
  };

  const handleNormalizeWeights = () => {
    const sum = Object.values(targetWeights).reduce((s, v) => s + Math.max(0, Number(v) || 0), 0);
    if (sum <= 0) {
      applyPreset('equal');
      return;
    }
    const keys = activePortfolio.map(p => p.symbol);
    const next = {};
    let running = 0;
    keys.forEach((sym, idx) => {
      if (idx === keys.length - 1) {
        next[sym] = parseFloat(Math.max(0, 100 - running).toFixed(1));
      } else {
        const w = parseFloat((((Math.max(0, Number(targetWeights[sym]) || 0)) / sum) * 100).toFixed(1));
        next[sym] = w;
        running += w;
      }
    });
    setActivePreset('custom');
    setTargetWeights(next);
  };

  const rebalancePlan = useMemo(() => {
    return computeRebalancePlan({
      portfolio: activePortfolio,
      marketPrices,
      targetWeights,
      extraCash: Number(extraCashInput) || 0,
      lotSize: 100,
      feePct: 0,
      taxPct: 0.1,
    });
  }, [activePortfolio, marketPrices, targetWeights, extraCashInput]);

  if (activePortfolio.length === 0) {
    return (
      <div className="py-12 text-center text-gray-400 dark:text-slate-500 text-xs">
        <span className="text-3xl block mb-2">⚖️</span>
        <p className="font-bold text-gray-700 dark:text-slate-300">Chưa có cổ phiếu đang nắm giữ</p>
        <p className="mt-1">Hãy thêm ít nhất 1–2 mã cổ phiếu vào danh mục để phân tích tương quan và lập kế hoạch tái cân bằng.</p>
      </div>
    );
  }

  const { summary, items } = rebalancePlan;

  return (
    <div className="space-y-4">
      {/* Thanh chuyển Sub-View gọn gàng */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="inline-flex items-center bg-gray-100 dark:bg-slate-800 p-1 rounded-2xl text-xs self-start">
          <button
            type="button"
            onClick={() => setSubView('rebalancer')}
            className={`px-3.5 py-1.5 rounded-xl font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
              subView === 'rebalancer'
                ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-300 shadow-xs'
                : 'text-gray-500 dark:text-slate-400 hover:text-gray-800 dark:hover:text-slate-200'
            }`}
          >
            <span>⚖️</span> Tái Cân Bằng (Lô 100 cp)
          </button>
          <button
            type="button"
            onClick={() => setSubView('correlation')}
            className={`px-3.5 py-1.5 rounded-xl font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
              subView === 'correlation'
                ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-300 shadow-xs'
                : 'text-gray-500 dark:text-slate-400 hover:text-gray-800 dark:hover:text-slate-200'
            }`}
          >
            <span>🔗</span> Ma Trận Tương Quan ({activePortfolio.length} mã)
          </button>
        </div>

        <div className="flex items-center gap-2 text-[11px] text-gray-500 dark:text-slate-400">
          {loadingOhlc ? (
            <span className="animate-pulse">⏳ Đang đồng bộ 180 ngày nến DNSE...</span>
          ) : (
            <span
              className={`px-2.5 py-1 rounded-full font-bold border ${
                corrResult.verdictTone === 'good'
                  ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/50'
                  : corrResult.verdictTone === 'danger'
                  ? 'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800/50'
                  : 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800/50'
              }`}
            >
              Điểm đa dạng hóa: {corrResult.diversificationScore}/100 (r TB = {corrResult.avgCorrelation})
            </span>
          )}
        </div>
      </div>

      {/* PANEL 1: CÔNG CỤ TÁI CÂN BẰNG DANH MỤC (REBALANCER) */}
      {subView === 'rebalancer' && (
        <div className="space-y-4">
          {/* Thanh chiến lược tỷ trọng & tiền nạp thêm */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 bg-gray-50/80 dark:bg-slate-800/40 p-4 rounded-2xl border border-gray-100 dark:border-slate-800 text-xs">
            <div className="lg:col-span-6 space-y-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-gray-500 dark:text-slate-400 block">
                Chiến lược phân bổ tỷ trọng mục tiêu
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { id: 'equal', label: '📐 Tỷ trọng đều (Equal Weight)' },
                  { id: 'risk_parity', label: '🛡️ Risk Parity (Ưu tiên ít biến động)' },
                  { id: 'current', label: '📌 Giữ tỷ trọng hiện tại' },
                ].map(p => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => applyPreset(p.id)}
                    className={`px-2.5 py-1.5 rounded-xl font-bold text-[11px] border transition-colors cursor-pointer ${
                      activePreset === p.id
                        ? 'bg-indigo-600 text-white border-indigo-600 shadow-2xs'
                        : 'bg-white dark:bg-slate-900 text-gray-700 dark:text-slate-300 border-gray-200 dark:border-slate-700 hover:border-indigo-300'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="lg:col-span-6 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-gray-500 dark:text-slate-400">
                  Tiền nạp thêm (+) / Rút bớt (-) khi tái cân bằng
                </span>
                {cashBalance > 0 && (
                  <button
                    type="button"
                    onClick={() => setExtraCashInput(String(Math.round(cashBalance)))}
                    className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                  >
                    Dùng tiền mặt ({fmtMoney(cashBalance)}đ)
                  </button>
                )}
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <input
                  type="number"
                  step="1000000"
                  value={extraCashInput}
                  onChange={e => setExtraCashInput(e.target.value)}
                  className="flex-1 min-w-[150px] bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-700 rounded-xl px-3 py-1.5 text-xs font-extrabold text-gray-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  placeholder="0"
                />
                {[0, 10_000_000, 50_000_000].map(val => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setExtraCashInput(String(val))}
                    className="px-2 py-1.5 rounded-xl text-[11px] font-bold bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-700 text-gray-600 dark:text-slate-300 hover:border-indigo-400 cursor-pointer"
                  >
                    {val === 0 ? '0đ' : `+${val / 1_000_000}tr`}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Cảnh báo tổng tỷ trọng khác 100% */}
          {!summary.isWeightBalanced && (
            <div className="flex items-center justify-between gap-2 p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 text-amber-800 dark:text-amber-300 text-xs">
              <span>
                ⚠️ Tổng tỷ trọng mục tiêu hiện là <b>{summary.weightSum}%</b> (hệ thống đang tự quy đổi tương đối về 100%).
              </span>
              <button
                type="button"
                onClick={handleNormalizeWeights}
                className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold text-[11px] shrink-0 cursor-pointer"
              >
                Chuẩn hóa về 100%
              </button>
            </div>
          )}

          {/* Bảng kế hoạch lệnh tái cân bằng tròn lô 100 cp */}
          <div className="overflow-x-auto rounded-2xl border border-gray-100 dark:border-slate-800">
            <table className="w-full text-xs text-left">
              <thead className="bg-gray-50 dark:bg-slate-950 text-gray-500 dark:text-slate-400 uppercase text-[10px] font-bold border-b border-gray-100 dark:border-slate-800">
                <tr>
                  <th className="px-4 py-3">Mã CP</th>
                  <th className="px-3 py-3 text-right">Hiện tại</th>
                  <th className="px-3 py-3 text-right w-32">Mục tiêu (%)</th>
                  <th className="px-3 py-3 text-right">Lệch</th>
                  <th className="px-3 py-3 text-right">Hành động (Lô 100)</th>
                  <th className="px-3 py-3 text-right">Giá trị GD</th>
                  <th className="px-3 py-3 text-right">Sau TCB</th>
                  <th className="px-4 py-3 text-right">Đặt nhanh</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-slate-800 bg-white dark:bg-slate-900">
                {items.map(item => {
                  const color = getStockColor(item.symbol);
                  const vol = corrResult.volatilities[item.symbol];
                  return (
                    <tr key={item.symbol} className="hover:bg-indigo-50/20 dark:hover:bg-slate-800/40 transition-colors">
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() => onSelectSymbolModal && onSelectSymbolModal(item.symbol)}
                          className="inline-flex items-center px-2 py-0.5 rounded-lg font-black border cursor-pointer"
                          style={{ backgroundColor: `${color}15`, borderColor: `${color}40`, color }}
                        >
                          {item.symbol}
                        </button>
                        <div className="text-[10px] text-gray-400 dark:text-slate-500 mt-0.5">
                          {item.currentQty.toLocaleString()} cp • {fmtMoney(item.price)}đ
                          {vol ? ` • σ ${vol}%` : ''}
                        </div>
                      </td>

                      <td className="px-3 py-3 text-right">
                        <div className="font-bold text-gray-800 dark:text-slate-200">{item.currentWeightPct}%</div>
                        <div className="text-[10px] text-gray-400">{fmtMoney(item.currentValue)}đ</div>
                      </td>

                      <td className="px-3 py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <input
                            type="number"
                            min="0"
                            max="100"
                            step="0.5"
                            value={targetWeights[item.symbol] ?? 0}
                            onChange={e => {
                              setActivePreset('custom');
                              setTargetWeights(prev => ({
                                ...prev,
                                [item.symbol]: e.target.value === '' ? 0 : Number(e.target.value),
                              }));
                            }}
                            className="w-16 text-right bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-lg px-2 py-1 text-xs font-extrabold text-indigo-700 dark:text-indigo-300 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                          />
                          <span className="text-gray-400 font-bold">%</span>
                        </div>
                      </td>

                      <td className="px-3 py-3 text-right font-bold">
                        <span className={item.driftPct > 1 ? 'text-rose-600 dark:text-rose-400' : item.driftPct < -1 ? 'text-emerald-600 dark:text-emerald-400' : 'text-gray-400'}>
                          {item.driftPct > 0 ? '+' : ''}{item.driftPct}%
                        </span>
                      </td>

                      <td className="px-3 py-3 text-right">
                        {item.action === 'BUY' && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-black text-[11px] bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/50">
                            + Mua {item.tradeQty.toLocaleString()} cp
                          </span>
                        )}
                        {item.action === 'SELL' && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-black text-[11px] bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800/50">
                            - Bán {item.tradeQty.toLocaleString()} cp
                          </span>
                        )}
                        {item.action === 'HOLD' && (
                          <span className="text-gray-400 dark:text-slate-500 font-semibold">Giữ nguyên</span>
                        )}
                      </td>

                      <td className="px-3 py-3 text-right">
                        {item.tradeValue > 0 ? (
                          <>
                            <div className="font-bold text-gray-800 dark:text-slate-200">{fmtMoney(item.tradeValue)}đ</div>
                            <div className="text-[10px] text-gray-400">
                              Phí/Thuế: {fmtMoney(item.estimatedFee + item.estimatedTax)}đ
                            </div>
                          </>
                        ) : (
                          <span className="text-gray-300 dark:text-slate-600">—</span>
                        )}
                      </td>

                      <td className="px-3 py-3 text-right font-bold text-indigo-600 dark:text-indigo-400">
                        {item.postWeightPct}%
                      </td>

                      <td className="px-4 py-3 text-right">
                        {item.action === 'BUY' && onNavigateBuy && (
                          <button
                            type="button"
                            onClick={() => onNavigateBuy({
                              symbol: item.symbol,
                              quantity: String(item.tradeQty),
                              price: item.price ? String(item.price / 1000) : '',
                            })}
                            className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] cursor-pointer"
                          >
                            🛒 Mua
                          </button>
                        )}
                        {item.action === 'SELL' && onNavigateSell && (
                          <button
                            type="button"
                            onClick={() => onNavigateSell({
                              symbol: item.symbol,
                              quantity: String(item.tradeQty),
                              price: item.price ? String(item.price / 1000) : '',
                            })}
                            className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold text-[11px] cursor-pointer"
                          >
                            💸 Bán
                          </button>
                        )}
                        {item.action === 'HOLD' && (
                          <span className="text-[10px] text-gray-400">Đạt chuẩn</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Tổng kết dòng tiền tái cân bằng */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="p-3 rounded-2xl bg-emerald-50/60 dark:bg-emerald-950/30 border border-emerald-100 dark:border-emerald-900/50">
              <span className="text-[10px] uppercase font-bold text-emerald-700 dark:text-emerald-400 block">Tổng cần Mua</span>
              <span className="text-sm font-black text-emerald-700 dark:text-emerald-300 mt-0.5 block">
                {fmtMoney(summary.totalBuyValue)}đ
              </span>
            </div>
            <div className="p-3 rounded-2xl bg-rose-50/60 dark:bg-rose-950/30 border border-rose-100 dark:border-rose-900/50">
              <span className="text-[10px] uppercase font-bold text-rose-700 dark:text-rose-400 block">Tổng cần Bán</span>
              <span className="text-sm font-black text-rose-700 dark:text-rose-300 mt-0.5 block">
                {fmtMoney(summary.totalSellValue)}đ
              </span>
            </div>
            <div className="p-3 rounded-2xl bg-gray-50 dark:bg-slate-800/60 border border-gray-100 dark:border-slate-800">
              <span className="text-[10px] uppercase font-bold text-gray-500 dark:text-slate-400 block">Phí + Thuế dự kiến</span>
              <span className="text-sm font-black text-gray-800 dark:text-slate-200 mt-0.5 block">
                {fmtMoney(summary.totalEstimatedFees + summary.totalEstimatedTaxes)}đ
              </span>
            </div>
            <div className="p-3 rounded-2xl bg-indigo-50/60 dark:bg-indigo-950/30 border border-indigo-100 dark:border-indigo-900/50">
              <span className="text-[10px] uppercase font-bold text-indigo-700 dark:text-indigo-400 block">Tiền dư / thiếu sau lô 100</span>
              <span className={`text-sm font-black mt-0.5 block ${summary.leftoverCash >= 0 ? 'text-indigo-700 dark:text-indigo-300' : 'text-rose-600 dark:text-rose-400'}`}>
                {summary.leftoverCash >= 0 ? '+' : ''}{fmtMoney(summary.leftoverCash)}đ
              </span>
            </div>
          </div>
        </div>
      )}

      {/* PANEL 2: MA TRẬN TƯƠNG QUAN (CORRELATION HEATMAP) */}
      {subView === 'correlation' && (
        <div className="space-y-4">
          {corrResult.symbols.length < 2 ? (
            <div className="py-10 text-center text-xs text-gray-400 dark:text-slate-500 bg-gray-50/60 dark:bg-slate-800/40 rounded-2xl border border-gray-100 dark:border-slate-800">
              Cần nắm giữ tối thiểu <b>2 mã cổ phiếu</b> để xây dựng Ma trận tương quan Pearson.
            </div>
          ) : (
            <>
              {/* Nhận định đa dạng hóa & Cảnh báo cặp tương quan cao */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                <div className="p-3.5 rounded-2xl bg-gray-50/80 dark:bg-slate-800/50 border border-gray-100 dark:border-slate-800 space-y-1.5">
                  <div className="font-bold text-gray-800 dark:text-slate-100 flex items-center justify-between">
                    <span>🛡️ Đánh giá Đa dạng hóa</span>
                    <span className="text-indigo-600 dark:text-indigo-400 font-black">
                      {corrResult.diversificationScore}/100
                    </span>
                  </div>
                  <p className="text-[11px] text-gray-600 dark:text-slate-300 leading-relaxed">
                    {corrResult.verdict}
                  </p>
                  <p className="text-[10px] text-gray-400 dark:text-slate-500">
                    {corrResult.hasRealCandleData
                      ? 'Tính trên chuỗi lợi suất đóng cửa hàng ngày 180 ngày từ DNSE (Pearson r).'
                      : 'Đang dùng ước lượng theo nhóm ngành (chưa tải được nến lịch sử DNSE).'}
                  </p>
                </div>

                <div className="p-3.5 rounded-2xl bg-gray-50/80 dark:bg-slate-800/50 border border-gray-100 dark:border-slate-800 space-y-1.5">
                  <div className="font-bold text-gray-800 dark:text-slate-100">
                    ⚠️ Cặp cổ phiếu đồng pha cao (r ≥ 0.70)
                  </div>
                  {corrResult.highRiskPairs.length === 0 ? (
                    <p className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold">
                      ✅ Không có cặp cổ phiếu nào bị chồng chéo rủi ro đồng pha cao!
                    </p>
                  ) : (
                    <div className="flex flex-wrap gap-1.5 pt-0.5">
                      {corrResult.highRiskPairs.slice(0, 6).map(pair => (
                        <span
                          key={`${pair.symA}-${pair.symB}`}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-bold bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800/60"
                        >
                          {pair.symA} ↔ {pair.symB}: <span className="font-mono">{pair.r.toFixed(2)}</span>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Bảng Heatmap Tương quan */}
              <div className="overflow-x-auto rounded-2xl border border-gray-100 dark:border-slate-800">
                <table className="w-full text-xs text-center border-collapse">
                  <thead>
                    <tr className="bg-gray-50 dark:bg-slate-950 border-b border-gray-100 dark:border-slate-800">
                      <th className="p-2.5 text-left text-[11px] font-bold text-gray-500 dark:text-slate-400 sticky left-0 bg-gray-50 dark:bg-slate-950 z-10">
                        Mã CP
                      </th>
                      {corrResult.symbols.map(sym => (
                        <th key={sym} className="p-2.5 text-[11px] font-black text-gray-700 dark:text-slate-200 min-w-[60px]">
                          {sym}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 dark:divide-slate-800">
                    {corrResult.symbols.map((symA, i) => (
                      <tr key={symA}>
                        <td className="p-2.5 text-left font-black text-gray-800 dark:text-slate-100 bg-gray-50/70 dark:bg-slate-900 sticky left-0 z-10 border-r border-gray-100 dark:border-slate-800">
                          <div>{symA}</div>
                          <div className="text-[10px] font-normal text-gray-400">
                            σ {corrResult.volatilities[symA]}%
                          </div>
                        </td>
                        {corrResult.matrix[i].map((cell, j) => {
                          const symB = corrResult.symbols[j];
                          const isDiag = i === j;
                          return (
                            <td
                              key={`${symA}-${symB}`}
                              className={`p-2.5 font-mono text-xs border border-white/60 dark:border-slate-900 ${getCorrCellStyle(cell.r, isDiag)}`}
                              title={
                                isDiag
                                  ? `${symA}: Độ biến động năm hóa ${corrResult.volatilities[symA]}%`
                                  : `${symA} ↔ ${symB}: Pearson r = ${cell.r.toFixed(2)} (${cell.isEstimated ? 'Ước lượng ngành' : `${cell.commonDays} phiên trùng`})`
                              }
                            >
                              {isDiag ? '1.00' : `${cell.r.toFixed(2)}${cell.isEstimated ? '*' : ''}`}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Chú thích thang màu */}
              <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-gray-500 dark:text-slate-400">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded bg-teal-200 dark:bg-teal-900" /> Rất thấp (&lt;0.15)</span>
                  <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded bg-emerald-100 dark:bg-emerald-950" /> Tốt (0.15–0.40)</span>
                  <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded bg-amber-100 dark:bg-amber-950" /> Trung bình (0.40–0.65)</span>
                  <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded bg-rose-300 dark:bg-rose-900" /> Cao (0.65–0.80)</span>
                  <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded bg-rose-500" /> Rất cao (≥0.80)</span>
                </div>
                <span>* Ký hiệu ước lượng khi thiếu dữ liệu nến lịch sử</span>
              </div>
            </>
          )}
        </div>
      )}

      {/* Giải Thích Chiến Lược Tái Cân Bằng Từ AI */}
      {activePortfolio.length > 0 && (
        <AiCopilotCard
          scope="rebalance_brief"
          entityKey={`rebal_${activePortfolio.length}`}
          title="AI Rebalance Brief — Lý Do & Ưu Tiên Tái Cân Bằng"
          subtitle="Giải thích mối liên hệ tương quan giữa các mã và thứ tự ưu tiên giao dịch lô 100 CP để giảm rủi ro tập trung"
          buttonLabel="Phân tích tái cân bằng AI"
          compact
          buildContext={() => ({
            holdingsCount: activePortfolio.length,
            cashPct: rebalancePlan?.cashPct ?? 0,
            highCorrCount: (corrResult?.highPairs || []).length,
            highPairs: (corrResult?.highPairs || []).slice(0, 5),
            trades: (rebalancePlan?.rows || [])
              .filter(r => Math.abs(r.suggestedShares || 0) >= 100)
              .slice(0, 8)
              .map(r => ({
                symbol: r.symbol,
                currentPct: r.currentPct,
                targetPct: r.targetPct,
                action: r.action,
                shares: r.suggestedShares,
              })),
          })}
        />
      )}
    </div>
  );
}
