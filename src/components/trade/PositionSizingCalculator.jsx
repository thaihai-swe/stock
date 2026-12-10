import { useEffect, useMemo, useState } from 'react';
import { fmtMoney } from '../../utils/format.js';
import { computePositionSizing } from '../../utils/portfolioOptimizer.js';

export default function PositionSizingCalculator({
  symbol = '',
  entryPriceThousand = '',
  feePct = 0.15,
  defaultCapital = 100_000_000,
  onApplyToBuyForm,
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [capitalInput, setCapitalInput] = useState(() => String(Math.round(defaultCapital || 100_000_000)));
  const [riskPct, setRiskPct] = useState('2');
  const [maxWeightPct, setMaxWeightPct] = useState('25');
  const [entryInput, setEntryInput] = useState(entryPriceThousand || '');
  const [stopLossInput, setStopLossInput] = useState('');
  const [targetInput, setTargetInput] = useState('');

  // Đồng bộ giá vào lệnh khi người dùng đổi giá ở BuyForm
  useEffect(() => {
    if (entryPriceThousand && Number(entryPriceThousand) > 0) {
      setEntryInput(String(entryPriceThousand));
    }
  }, [entryPriceThousand]);

  // Đồng bộ tổng vốn mặc định khi portfolio tải xong lần đầu (nếu user chưa tự sửa)
  useEffect(() => {
    if (defaultCapital > 0 && capitalInput === '100000000') {
      setCapitalInput(String(Math.round(defaultCapital)));
    }
  }, [defaultCapital]);

  const entryVnd = (Number(entryInput) || 0) * 1000;
  const stopLossVnd = (Number(stopLossInput) || 0) * 1000;
  const targetVnd = (Number(targetInput) || 0) * 1000;

  const sizing = useMemo(() => {
    return computePositionSizing({
      totalCapital: Number(capitalInput) || 0,
      riskPct: Number(riskPct) || 0,
      entryPrice: entryVnd,
      stopLossPrice: stopLossVnd,
      targetPrice: targetVnd,
      maxPositionWeightPct: Number(maxWeightPct) || 25,
      feePct: Number(feePct) || 0.15,
      lotSize: 100,
    });
  }, [capitalInput, riskPct, entryVnd, stopLossVnd, targetVnd, maxWeightPct, feePct]);

  const applyStopLossPct = (pct) => {
    const e = Number(entryInput);
    if (!e || e <= 0) return;
    setStopLossInput(String(Number((e * (1 - pct / 100)).toFixed(2))));
  };

  const applyTargetPct = (pct) => {
    const e = Number(entryInput);
    if (!e || e <= 0) return;
    setTargetInput(String(Number((e * (1 + pct / 100)).toFixed(2))));
  };

  return (
    <div className="rounded-2xl border border-indigo-200/80 dark:border-indigo-900/60 bg-indigo-50/40 dark:bg-indigo-950/20 overflow-hidden transition-all">
      {/* Nút gập / mở gọn gàng */}
      <button
        type="button"
        onClick={() => setIsOpen(prev => !prev)}
        className="w-full px-4 py-3 flex items-center justify-between gap-2 text-left hover:bg-indigo-50/80 dark:hover:bg-indigo-950/40 transition-colors cursor-pointer"
      >
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-base">📐</span>
          <div>
            <span className="text-xs font-extrabold text-indigo-800 dark:text-indigo-300 block">
              Máy Tính Khối Lượng Vào Lệnh (Position Sizing · Lô 100 cp)
            </span>
            <span className="text-[11px] text-indigo-600/80 dark:text-indigo-400/80 block">
              Tính số cổ phiếu tối ưu theo % rủi ro chấp nhận, giá cắt lỗ &amp; tỷ lệ R:R
            </span>
          </div>
        </div>
        <span className="text-xs font-bold text-indigo-600 dark:text-indigo-400 shrink-0">
          {isOpen ? '▲ Thu gọn' : '▼ Mở tính'}
        </span>
      </button>

      {isOpen && (
        <div className="p-4 pt-2 border-t border-indigo-100 dark:border-indigo-900/50 space-y-3.5 text-xs">
          {/* Hàng 1: Tổng vốn, % Rủi ro, Trần tỷ trọng */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[10px] font-bold uppercase text-gray-500 dark:text-slate-400 mb-1">
                Tổng vốn tài khoản (VNĐ)
              </label>
              <input
                type="number"
                step="1000000"
                min="0"
                value={capitalInput}
                onChange={e => setCapitalInput(e.target.value)}
                className="w-full bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-extrabold text-gray-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-[10px] font-bold uppercase text-gray-500 dark:text-slate-400">
                  Rủi ro tối đa (%)
                </label>
                <div className="flex items-center gap-1">
                  {['1', '2', '3'].map(v => (
                    <button
                      key={v}
                      type="button"
                      onClick={() => setRiskPct(v)}
                      className={`text-[10px] font-bold px-1.5 py-0.2 rounded-md border cursor-pointer ${
                        riskPct === v
                          ? 'bg-indigo-600 text-white border-indigo-600'
                          : 'bg-white dark:bg-slate-800 text-gray-500 border-gray-200 dark:border-slate-700'
                      }`}
                    >
                      {v}%
                    </button>
                  ))}
                </div>
              </div>
              <input
                type="number"
                step="0.5"
                min="0.1"
                max="20"
                value={riskPct}
                onChange={e => setRiskPct(e.target.value)}
                className="w-full bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-extrabold text-gray-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-[10px] font-bold uppercase text-gray-500 dark:text-slate-400">
                  Trần tỷ trọng 1 mã (%)
                </label>
                <div className="flex items-center gap-1">
                  {['20', '25', '35'].map(v => (
                    <button
                      key={v}
                      type="button"
                      onClick={() => setMaxWeightPct(v)}
                      className={`text-[10px] font-bold px-1.5 py-0.2 rounded-md border cursor-pointer ${
                        maxWeightPct === v
                          ? 'bg-indigo-600 text-white border-indigo-600'
                          : 'bg-white dark:bg-slate-800 text-gray-500 border-gray-200 dark:border-slate-700'
                      }`}
                    >
                      {v}%
                    </button>
                  ))}
                </div>
              </div>
              <input
                type="number"
                step="5"
                min="5"
                max="100"
                value={maxWeightPct}
                onChange={e => setMaxWeightPct(e.target.value)}
                className="w-full bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-extrabold text-gray-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>

          {/* Hàng 2: Giá vào, Giá cắt lỗ (Stop-Loss), Giá mục tiêu (Take-Profit) */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[10px] font-bold uppercase text-gray-500 dark:text-slate-400 mb-1">
                Giá vào lệnh (×1.000đ)
              </label>
              <input
                type="number"
                step="any"
                min="0.1"
                value={entryInput}
                onChange={e => setEntryInput(e.target.value)}
                placeholder="VD: 26.5"
                className="w-full bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-extrabold text-gray-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-[10px] font-bold uppercase text-rose-600 dark:text-rose-400">
                  Cắt lỗ SL (×1.000đ)
                </label>
                <div className="flex items-center gap-1">
                  {[5, 7, 10].map(p => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => applyStopLossPct(p)}
                      className="text-[10px] font-bold px-1.5 py-0.2 rounded-md bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800/50 cursor-pointer"
                    >
                      -{p}%
                    </button>
                  ))}
                </div>
              </div>
              <input
                type="number"
                step="any"
                min="0.1"
                value={stopLossInput}
                onChange={e => setStopLossInput(e.target.value)}
                placeholder="VD: 24.5"
                className="w-full bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-900/60 rounded-xl px-3 py-2 text-xs font-extrabold text-rose-700 dark:text-rose-300 focus:outline-none focus:ring-2 focus:ring-rose-500"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-[10px] font-bold uppercase text-emerald-600 dark:text-emerald-400">
                  Mục tiêu TP (tuỳ chọn)
                </label>
                <div className="flex items-center gap-1">
                  {[15, 20, 30].map(p => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => applyTargetPct(p)}
                      className="text-[10px] font-bold px-1.5 py-0.2 rounded-md bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/50 cursor-pointer"
                    >
                      +{p}%
                    </button>
                  ))}
                </div>
              </div>
              <input
                type="number"
                step="any"
                min="0.1"
                value={targetInput}
                onChange={e => setTargetInput(e.target.value)}
                placeholder="VD: 31.5"
                className="w-full bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-900/60 rounded-xl px-3 py-2 text-xs font-extrabold text-emerald-700 dark:text-emerald-300 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
          </div>

          {/* Kết quả khuyến nghị */}
          {sizing.isValid ? (
            <div className="bg-white dark:bg-slate-900 rounded-2xl p-3.5 border border-indigo-100 dark:border-slate-800 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-[10px] uppercase font-bold text-gray-400 block">
                    Khối lượng khuyến nghị (tròn lô 100 cp)
                  </span>
                  <div className="flex items-baseline gap-2 mt-0.5">
                    <span className="text-xl font-black text-indigo-700 dark:text-indigo-300">
                      {sizing.recommendedShares.toLocaleString()} cp
                    </span>
                    <span className="text-[11px] font-bold text-gray-500 dark:text-slate-400">
                      ({fmtMoney(sizing.totalCostWithFee)}đ · {sizing.portfolioWeightPct}% vốn)
                    </span>
                  </div>
                  <span className="text-[10px] text-gray-400 dark:text-slate-500 block mt-0.5">
                    {sizing.limitedBy === 'weight_cap'
                      ? `Giới hạn bởi trần tỷ trọng ${maxWeightPct}% (theo rủi ro là ${sizing.sharesByRisk.toLocaleString()} cp)`
                      : `Giới hạn bởi ngân sách rủi ro ${riskPct}% (${fmtMoney(sizing.riskBudgetVnd)}đ)`}
                  </span>
                </div>

                {onApplyToBuyForm && sizing.recommendedShares > 0 && (
                  <button
                    type="button"
                    onClick={() => onApplyToBuyForm({
                      quantity: String(sizing.recommendedShares),
                      price: entryInput,
                      noteHint: `SL: ${stopLossInput}${targetInput ? ` | TP: ${targetInput}` : ''}${sizing.rrRatio ? ` (R:R ${sizing.rrRatio}:1)` : ''}`,
                    })}
                    className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs shadow-xs cursor-pointer shrink-0"
                  >
                    ✅ Áp dụng {sizing.recommendedShares.toLocaleString()} cp{symbol ? ` ${symbol}` : ''}
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-2 border-t border-gray-100 dark:border-slate-800 text-[11px]">
                <div>
                  <span className="text-gray-400 block">Lỗ tối đa nếu chạm SL (-{sizing.stopLossPct}%):</span>
                  <span className="font-black text-rose-600 dark:text-rose-400">
                    -{fmtMoney(sizing.actualRiskVnd)}đ (-{sizing.actualRiskPct}% vốn)
                  </span>
                </div>

                {sizing.rrRatio !== null ? (
                  <>
                    <div>
                      <span className="text-gray-400 block">Lãi kỳ vọng tại TP (+{sizing.targetGainPct}%):</span>
                      <span className="font-black text-emerald-600 dark:text-emerald-400">
                        +{fmtMoney(sizing.expectedProfitVnd)}đ
                      </span>
                    </div>
                    <div>
                      <span className="text-gray-400 block">Tỷ lệ Reward / Risk:</span>
                      <span className={`font-black ${
                        sizing.rrVerdict?.tone === 'good'
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : sizing.rrVerdict?.tone === 'danger'
                          ? 'text-rose-600 dark:text-rose-400'
                          : 'text-amber-600 dark:text-amber-400'
                      }`}>
                        {sizing.rrRatio} : 1 · {sizing.rrVerdict?.label}
                      </span>
                    </div>
                  </>
                ) : (
                  <div className="sm:col-span-2 text-gray-400 italic self-center">
                    Nhập thêm Giá mục tiêu (TP) để kiểm tra tỷ lệ R:R trước khi vào lệnh.
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="text-[11px] text-amber-700 dark:text-amber-300 bg-amber-50/70 dark:bg-amber-950/40 px-3 py-2 rounded-xl border border-amber-200/70 dark:border-amber-900/50">
              ℹ️ {sizing.error}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
