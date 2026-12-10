import { useMemo, useState } from 'react';
import { fmtMoney, getStockColor, plColor } from '../../utils/format.js';
import { simulateMarketShock, simulatePortfolioWhatIf } from '../../utils/scenarioAnalytics.js';

const SHOCK_PRESETS = [
  { label: 'Sập -20%', value: -20 },
  { label: 'Chỉnh -10%', value: -10 },
  { label: 'Rung -5%', value: -5 },
  { label: 'Tăng +10%', value: 10 },
  { label: 'Bùng nổ +20%', value: 20 },
];

export default function PortfolioWhatIfSimulator({
  portfolio = [],
  marketPrices = {},
  fundamentalsMap = {},
  cashBalance = 0,
  onSelectSymbolModal,
}) {
  const activePortfolio = useMemo(
    () => portfolio.filter(p => p && p.symbol && p.totalQty > 0),
    [portfolio]
  );

  const [mode, setMode] = useState('shock'); // 'shock' | 'trade'
  const [vnindexShockPct, setVnindexShockPct] = useState(-10);

  // State cho chế độ Giả lập Đổi mã / Cơ cấu
  const [actions, setActions] = useState([]);
  const [draftType, setDraftType] = useState('SELL');
  const [draftSymbol, setDraftSymbol] = useState(() => activePortfolio[0]?.symbol || '');
  const [draftQty, setDraftQty] = useState('1000');
  const [draftPrice, setDraftPrice] = useState(() => {
    const first = activePortfolio[0];
    if (!first) return '';
    const p = marketPrices[first.symbol]?.price || first.avgCost || 0;
    return p > 0 ? String(Number((p / 1000).toFixed(2))) : '';
  });

  // 1. Kết quả mô phỏng Sốc thị trường
  const shockResult = useMemo(() => {
    return simulateMarketShock({
      portfolio: activePortfolio,
      marketPrices,
      fundamentalsMap,
      cashBalance,
      vnindexChangePct: vnindexShockPct,
    });
  }, [activePortfolio, marketPrices, fundamentalsMap, cashBalance, vnindexShockPct]);

  // 2. Kết quả mô phỏng Đổi mã / Cơ cấu
  const whatIfResult = useMemo(() => {
    return simulatePortfolioWhatIf({
      portfolio: activePortfolio,
      marketPrices,
      fundamentalsMap,
      cashBalance,
      actions,
    });
  }, [activePortfolio, marketPrices, fundamentalsMap, cashBalance, actions]);

  function handleSelectDraftSymbol(symRaw) {
    const sym = String(symRaw || '').trim().toUpperCase();
    setDraftSymbol(sym);
    const holding = activePortfolio.find(p => p.symbol === sym);
    const prc = marketPrices[sym]?.price || holding?.avgCost || fundamentalsMap[sym]?.price || 0;
    if (prc > 0) {
      setDraftPrice(String(Number((prc / 1000).toFixed(2))));
    }
    if (draftType === 'SELL' && holding) {
      setDraftQty(String(holding.totalQty));
    }
  }

  function handleAddAction(e) {
    e.preventDefault();
    const sym = draftSymbol.trim().toUpperCase();
    const qty = Math.max(0, Math.round(Number(draftQty) || 0));
    const prc = Math.max(0, Number(draftPrice) || 0) * 1000;
    if (!sym || qty <= 0 || prc <= 0) return;

    setActions(prev => [
      ...prev,
      {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        type: draftType,
        symbol: sym,
        quantity: qty,
        price: prc,
      },
    ]);
  }

  if (activePortfolio.length === 0) {
    return (
      <div className="py-12 text-center text-gray-400 dark:text-slate-500 text-xs">
        <span className="text-3xl block mb-2">🧪</span>
        <p className="font-bold text-gray-700 dark:text-slate-300">Chưa có cổ phiếu đang nắm giữ</p>
        <p className="mt-1">Hãy thêm vị thế cổ phiếu để chạy mô phỏng kịch bản sốc thị trường và cơ cấu danh mục.</p>
      </div>
    );
  }

  const { summary: shockSum, items: shockItems } = shockResult;
  const { before, after, deltas, sectorComparison } = whatIfResult;

  return (
    <div className="space-y-4">
      {/* Thanh chuyển Chế độ What-If */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="inline-flex items-center bg-gray-100 dark:bg-slate-800 p-1 rounded-2xl text-xs self-start">
          <button
            type="button"
            onClick={() => setMode('shock')}
            className={`px-3.5 py-1.5 rounded-xl font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
              mode === 'shock'
                ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-300 shadow-xs'
                : 'text-gray-500 dark:text-slate-400 hover:text-gray-800 dark:hover:text-slate-200'
            }`}
          >
            <span>🌪️</span> Sốc VN-Index (Beta Stress)
          </button>
          <button
            type="button"
            onClick={() => setMode('trade')}
            className={`px-3.5 py-1.5 rounded-xl font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
              mode === 'trade'
                ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-300 shadow-xs'
                : 'text-gray-500 dark:text-slate-400 hover:text-gray-800 dark:hover:text-slate-200'
            }`}
          >
            <span>🔀</span> Giả Lập Đổi Mã / Cơ Cấu
          </button>
        </div>

        <span className="text-[11px] text-gray-400 dark:text-slate-500">
          Mô phỏng hoàn toàn trong bộ nhớ — không ảnh hưởng sổ lệnh thật
        </span>
      </div>

      {/* CHẾ ĐỘ 1: SỐC THỊ TRƯỜNG VN-INDEX */}
      {mode === 'shock' && (
        <div className="space-y-4">
          {/* Thanh điều khiển kịch bản sốc */}
          <div className="bg-gray-50/80 dark:bg-slate-800/40 p-4 rounded-2xl border border-gray-100 dark:border-slate-800 space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="font-bold text-gray-700 dark:text-slate-200">
                  Giả định VN-Index biến động:
                </span>
                <span
                  className={`font-mono text-base font-black px-2.5 py-0.5 rounded-xl ${
                    vnindexShockPct >= 0
                      ? 'bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300'
                      : 'bg-rose-100 dark:bg-rose-950/70 text-rose-700 dark:text-rose-300'
                  }`}
                >
                  {vnindexShockPct > 0 ? '+' : ''}{vnindexShockPct}%
                </span>
              </div>

              <div className="flex items-center gap-1.5 flex-wrap">
                {SHOCK_PRESETS.map(p => (
                  <button
                    key={p.value}
                    type="button"
                    onClick={() => setVnindexShockPct(p.value)}
                    className={`px-2.5 py-1 rounded-xl font-bold text-[11px] border transition-colors cursor-pointer ${
                      vnindexShockPct === p.value
                        ? p.value < 0
                          ? 'bg-rose-600 text-white border-rose-600'
                          : 'bg-emerald-600 text-white border-emerald-600'
                        : 'bg-white dark:bg-slate-900 text-gray-600 dark:text-slate-300 border-gray-200 dark:border-slate-700 hover:border-indigo-400'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1">
              <input
                type="range"
                min="-30"
                max="30"
                step="1"
                value={vnindexShockPct}
                onChange={e => setVnindexShockPct(Number(e.target.value))}
                className="w-full accent-indigo-600 cursor-pointer"
              />
              <div className="flex justify-between text-[10px] text-gray-400 font-mono">
                <span>-30% (Khủng hoảng)</span>
                <span>-15%</span>
                <span>0%</span>
                <span>+15%</span>
                <span>+30% (Siêu sóng)</span>
              </div>
            </div>
          </div>

          {/* 4 Thẻ KPI Tác Động */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
            <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-gray-100 dark:border-slate-800">
              <span className="text-[10px] uppercase font-bold text-gray-400 block">Tác động Danh mục CP</span>
              <span className={`text-base sm:text-lg font-black mt-1 block ${plColor(shockSum.totalDeltaVal)}`}>
                {shockSum.totalDeltaVal >= 0 ? '+' : ''}{fmtMoney(shockSum.totalDeltaVal)}đ
              </span>
              <span className={`text-[11px] font-bold ${plColor(shockSum.stockImpactPct)}`}>
                ({shockSum.stockImpactPct >= 0 ? '+' : ''}{shockSum.stockImpactPct}% giá trị CP)
              </span>
            </div>

            <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-gray-100 dark:border-slate-800">
              <span className="text-[10px] uppercase font-bold text-gray-400 block">Tổng NAV Dự Kiến</span>
              <span className="text-base sm:text-lg font-black text-gray-900 dark:text-slate-100 mt-1 block">
                {fmtMoney(shockSum.projectedNav)}đ
              </span>
              <span className={`text-[11px] font-bold ${plColor(shockSum.navImpactPct)}`}>
                {shockSum.navImpactPct >= 0 ? '+' : ''}{shockSum.navImpactPct}% NAV (có đệm tiền mặt)
              </span>
            </div>

            <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-gray-100 dark:border-slate-800">
              <span className="text-[10px] uppercase font-bold text-gray-400 block">Beta Danh Mục (β)</span>
              <span className="text-base sm:text-lg font-black text-indigo-600 dark:text-indigo-400 mt-1 block font-mono">
                {shockSum.portfolioBeta}x
              </span>
              <span className="text-[11px] text-gray-400 block">
                {shockSum.portfolioBeta > 1.1 ? 'Biến động mạnh hơn VN-Index' : shockSum.portfolioBeta < 0.9 ? 'Phòng thủ êm hơn VN-Index' : 'Tương đương thị trường'}
              </span>
            </div>

            <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-gray-100 dark:border-slate-800">
              <span className="text-[10px] uppercase font-bold text-gray-400 block">
                {vnindexShockPct <= 0 ? 'Chịu đòn mạnh nhất' : 'Hưởng lợi mạnh nhất'}
              </span>
              {shockSum.hardestHit ? (
                <>
                  <span className="text-base sm:text-lg font-black text-gray-900 dark:text-slate-100 mt-1 block">
                    {shockSum.hardestHit.symbol}{' '}
                    <span className="text-xs font-mono text-gray-400">(β={shockSum.hardestHit.beta})</span>
                  </span>
                  <span className={`text-[11px] font-bold ${plColor(shockSum.hardestHit.deltaVal)}`}>
                    {shockSum.hardestHit.deltaVal >= 0 ? '+' : ''}{fmtMoney(shockSum.hardestHit.deltaVal)}đ
                  </span>
                </>
              ) : (
                <span className="text-gray-400">—</span>
              )}
            </div>
          </div>

          {/* Bảng chi tiết tác động từng mã */}
          <div className="overflow-x-auto rounded-2xl border border-gray-100 dark:border-slate-800">
            <table className="w-full text-xs text-left">
              <thead className="bg-gray-50 dark:bg-slate-950 text-gray-500 dark:text-slate-400 uppercase text-[10px] font-bold border-b border-gray-100 dark:border-slate-800">
                <tr>
                  <th className="px-4 py-3">Mã CP</th>
                  <th className="px-3 py-3 text-right">Beta (β)</th>
                  <th className="px-3 py-3 text-right">Giá hiện tại</th>
                  <th className="px-3 py-3 text-right">Giá dự kiến</th>
                  <th className="px-3 py-3 text-right">Biến động</th>
                  <th className="px-4 py-3 text-right">Tác động (VNĐ)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-slate-800 bg-white dark:bg-slate-900">
                {shockItems.map(item => {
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
                      <td className="px-3 py-2.5 text-right font-mono font-bold text-gray-700 dark:text-slate-300">
                        {item.beta}x{!item.hasRealBeta && <span className="text-[10px] text-gray-400">*</span>}
                      </td>
                      <td className="px-3 py-2.5 text-right text-gray-600 dark:text-slate-400">
                        {fmtMoney(item.price)}đ
                      </td>
                      <td className="px-3 py-2.5 text-right font-bold text-gray-900 dark:text-slate-100">
                        {fmtMoney(item.projectedPrice)}đ
                      </td>
                      <td className={`px-3 py-2.5 text-right font-mono font-bold ${plColor(item.projectedChangePct)}`}>
                        {item.projectedChangePct >= 0 ? '+' : ''}{item.projectedChangePct}%
                      </td>
                      <td className={`px-4 py-2.5 text-right font-black ${plColor(item.deltaVal)}`}>
                        {item.deltaVal >= 0 ? '+' : ''}{fmtMoney(item.deltaVal)}đ
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* CHẾ ĐỘ 2: GIẢ LẬP ĐỔI MÃ / CƠ CẤU DANH MỤC */}
      {mode === 'trade' && (
        <div className="space-y-4">
          {/* Form thêm lệnh giả lập */}
          <form
            onSubmit={handleAddAction}
            className="bg-gray-50/80 dark:bg-slate-800/40 p-4 rounded-2xl border border-gray-100 dark:border-slate-800 space-y-3 text-xs"
          >
            <div className="font-bold text-gray-700 dark:text-slate-200">
              ➕ Thêm lệnh giả lập (có thể kết hợp bán mã A + mua mã B cùng lúc):
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-12 gap-2.5 items-end">
              <div className="sm:col-span-2">
                <label className="block text-[10px] font-bold uppercase text-gray-400 mb-1">Loại</label>
                <select
                  value={draftType}
                  onChange={e => setDraftType(e.target.value)}
                  className="w-full bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-700 rounded-xl px-2.5 py-2 text-xs font-extrabold text-gray-800 dark:text-slate-100"
                >
                  <option value="SELL">💸 BÁN</option>
                  <option value="BUY">🛒 MUA</option>
                </select>
              </div>

              <div className="sm:col-span-3">
                <label className="block text-[10px] font-bold uppercase text-gray-400 mb-1">Mã CP</label>
                {draftType === 'SELL' ? (
                  <select
                    value={draftSymbol}
                    onChange={e => handleSelectDraftSymbol(e.target.value)}
                    className="w-full bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-700 rounded-xl px-2.5 py-2 text-xs font-extrabold text-gray-800 dark:text-slate-100 uppercase"
                  >
                    {activePortfolio.map(p => (
                      <option key={p.symbol} value={p.symbol}>
                        {p.symbol} ({p.totalQty.toLocaleString()} cp)
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="text"
                    value={draftSymbol}
                    onChange={e => handleSelectDraftSymbol(e.target.value)}
                    placeholder="VD: FPT, MBB..."
                    className="w-full bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-extrabold text-gray-800 dark:text-slate-100 uppercase"
                  />
                )}
              </div>

              <div className="sm:col-span-2">
                <label className="block text-[10px] font-bold uppercase text-gray-400 mb-1">Khối lượng</label>
                <input
                  type="number"
                  min="100"
                  step="100"
                  value={draftQty}
                  onChange={e => setDraftQty(e.target.value)}
                  className="w-full bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-extrabold text-gray-800 dark:text-slate-100"
                />
              </div>

              <div className="sm:col-span-3">
                <label className="block text-[10px] font-bold uppercase text-gray-400 mb-1">Giá (×1.000đ)</label>
                <input
                  type="number"
                  step="any"
                  min="0.1"
                  value={draftPrice}
                  onChange={e => setDraftPrice(e.target.value)}
                  placeholder="VD: 25.5"
                  className="w-full bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-extrabold text-gray-800 dark:text-slate-100"
                />
              </div>

              <div className="col-span-2 sm:col-span-2">
                <button
                  type="submit"
                  className="w-full py-2 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs cursor-pointer shadow-xs"
                >
                  + Giả lập
                </button>
              </div>
            </div>

            {/* Danh sách lệnh đang giả lập */}
            {actions.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-gray-200/60 dark:border-slate-700/60">
                {actions.map(act => (
                  <span
                    key={act.id}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-[11px] font-bold border ${
                      act.type === 'BUY'
                        ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/50'
                        : 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800/50'
                    }`}
                  >
                    <span>{act.type === 'BUY' ? '🛒 Mua' : '💸 Bán'}</span>
                    <span>{act.quantity.toLocaleString()} {act.symbol} @ {fmtMoney(act.price)}đ</span>
                    <button
                      type="button"
                      onClick={() => setActions(prev => prev.filter(a => a.id !== act.id))}
                      className="ml-0.5 hover:opacity-70 cursor-pointer"
                    >
                      ✕
                    </button>
                  </span>
                ))}
                <button
                  type="button"
                  onClick={() => setActions([])}
                  className="text-[11px] font-bold text-gray-400 hover:text-rose-500 ml-1 cursor-pointer"
                >
                  Xóa hết
                </button>
              </div>
            )}
          </form>

          {/* Đối chiếu Trước vs Sau (4 trụ cột) */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
            <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-gray-100 dark:border-slate-800">
              <span className="text-[10px] uppercase font-bold text-gray-400 block">Portfolio Beta (β)</span>
              <div className="mt-1 flex items-baseline gap-1.5 font-mono">
                <span className="text-sm text-gray-400">{before.portfolioBeta}x</span>
                <span className="text-gray-400">→</span>
                <span className="text-lg font-black text-indigo-600 dark:text-indigo-400">{after.portfolioBeta}x</span>
              </div>
              <span className={`text-[11px] font-bold ${deltas.betaDelta <= 0 ? 'text-emerald-600' : 'text-amber-600'}`}>
                {deltas.betaDelta > 0 ? `+${deltas.betaDelta} (rủi ro hơn)` : deltas.betaDelta < 0 ? `${deltas.betaDelta} (an toàn hơn)` : 'Không đổi'}
              </span>
            </div>

            <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-gray-100 dark:border-slate-800">
              <span className="text-[10px] uppercase font-bold text-gray-400 block">Tỷ trọng Tiền mặt</span>
              <div className="mt-1 flex items-baseline gap-1.5 font-mono">
                <span className="text-sm text-gray-400">{before.cashWeightPct}%</span>
                <span className="text-gray-400">→</span>
                <span className={`text-lg font-black ${after.cashBalance < 0 ? 'text-rose-600' : 'text-emerald-600 dark:text-emerald-400'}`}>
                  {after.cashWeightPct}%
                </span>
              </div>
              <span className="text-[11px] text-gray-400 block truncate">
                Sau GD: {fmtMoney(after.cashBalance)}đ
              </span>
            </div>

            <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-gray-100 dark:border-slate-800">
              <span className="text-[10px] uppercase font-bold text-gray-400 block">Tập trung Top 1 Mã</span>
              <div className="mt-1 flex items-baseline gap-1.5">
                <span className="text-sm text-gray-400">{before.maxStock?.weightPct || 0}%</span>
                <span className="text-gray-400">→</span>
                <span className={`text-lg font-black ${(after.maxStock?.weightPct || 0) > 40 ? 'text-rose-600' : 'text-gray-900 dark:text-slate-100'}`}>
                  {after.maxStock?.weightPct || 0}%
                </span>
              </div>
              <span className="text-[11px] text-gray-400 block">
                Top 1 sau GD: <b>{after.maxStock?.symbol || '—'}</b>
              </span>
            </div>

            <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-gray-100 dark:border-slate-800">
              <span className="text-[10px] uppercase font-bold text-gray-400 block">Ngành lớn nhất</span>
              <div className="mt-1 flex items-baseline gap-1.5">
                <span className="text-sm text-gray-400">{before.maxSector?.weightPct || 0}%</span>
                <span className="text-gray-400">→</span>
                <span className={`text-lg font-black ${(after.maxSector?.weightPct || 0) > 40 ? 'text-amber-600' : 'text-gray-900 dark:text-slate-100'}`}>
                  {after.maxSector?.weightPct || 0}%
                </span>
              </div>
              <span className="text-[11px] text-gray-400 block truncate">
                {after.maxSector?.sector || '—'}
              </span>
            </div>
          </div>

          {/* Bảng thay đổi Tỷ trọng ngành Trước -> Sau */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-gray-100 dark:border-slate-800 space-y-2.5 text-xs">
            <div className="font-bold text-gray-800 dark:text-slate-100 flex items-center justify-between">
              <span>🏭 Chuyển dịch tỷ trọng theo Nhóm Ngành (Trước → Sau)</span>
              {(after.maxSector?.weightPct || 0) > 40 && (
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800/50">
                  ⚠️ Tập trung ngành &gt; 40%
                </span>
              )}
            </div>
            <div className="space-y-2">
              {sectorComparison.map(sec => (
                <div key={sec.sector} className="space-y-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-bold text-gray-700 dark:text-slate-200">{sec.sector}</span>
                    <div className="flex items-center gap-2 font-mono">
                      <span className="text-gray-400">{sec.beforePct}%</span>
                      <span className="text-gray-400">→</span>
                      <span className="font-black text-indigo-600 dark:text-indigo-400">{sec.afterPct}%</span>
                      {sec.deltaPct !== 0 && (
                        <span className={`text-[10px] font-bold ${sec.deltaPct > 0 ? 'text-emerald-600' : 'text-rose-500'}`}>
                          ({sec.deltaPct > 0 ? '+' : ''}{sec.deltaPct}%)
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="relative h-2 bg-gray-100 dark:bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className="absolute inset-y-0 left-0 bg-gray-300 dark:bg-slate-600 rounded-full opacity-50"
                      style={{ width: `${Math.min(100, sec.beforePct)}%` }}
                    />
                    <div
                      className="absolute inset-y-0 left-0 bg-indigo-500 rounded-full transition-all"
                      style={{ width: `${Math.min(100, sec.afterPct)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
