import { useEffect, useMemo, useState } from 'react';
import {
  CartesianGrid,
  Cell,
  LabelList,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from 'recharts';
import { fetchDeepValueScan } from '../../utils/api.js';
import {
  CONFLUENCE_QUADRANTS,
  MOS_THRESHOLD_DEFAULT,
  TECH_THRESHOLD_DEFAULT,
  buildConfluenceMatrix,
  filterAndRankNetCashStocks,
} from '../../utils/confluenceAndDeepValue.js';
import { scanOverreactionOpportunities } from '../../utils/overreactionAndValueDrift.js';
import { fmtMoney, formatBn } from '../../utils/format.js';

function ConfluenceTooltip({ active, payload }) {
  if (!active || !payload || payload.length === 0) return null;
  const s = payload[0]?.payload;
  if (!s) return null;

  return (
    <div className="bg-white/95 dark:bg-slate-900/95 border border-gray-200 dark:border-slate-700 rounded-2xl p-3 shadow-lg text-xs space-y-1.5 min-w-[200px]">
      <div className="flex items-center justify-between gap-2 border-b border-gray-100 dark:border-slate-800 pb-1">
        <span className="font-black text-sm text-indigo-700 dark:text-indigo-300">
          {s.symbol} {s.inPortfolio ? '★' : ''}
        </span>
        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${s.quadrant.badgeClass}`}>
          {s.quadrant.icon} {s.quadrant.shortLabel}
        </span>
      </div>
      <div className="flex justify-between">
        <span className="text-gray-500">Thị giá:</span>
        <b className="text-gray-900 dark:text-white">{fmtMoney(s.close)}đ</b>
      </div>
      <div className="flex justify-between">
        <span className="text-gray-500">Biên an toàn (MoS):</span>
        <b className={s.marginOfSafety != null && s.marginOfSafety >= 10 ? 'text-emerald-600' : 'text-rose-500'}>
          {s.marginOfSafety != null ? (s.marginOfSafety >= 0 ? `+${s.marginOfSafety}%` : `${s.marginOfSafety}%`) : '—'}
        </b>
      </div>
      <div className="flex justify-between">
        <span className="text-gray-500">Tech Score:</span>
        <b className={s.techScore >= 0 ? 'text-emerald-600' : 'text-rose-500'}>
          {s.techScore > 0 ? `+${s.techScore}` : s.techScore} ({s.recommendText})
        </b>
      </div>
      {s.pb && (
        <div className="flex justify-between">
          <span className="text-gray-500">P/B · P/E:</span>
          <b>{s.pb}x · {s.pe ? `${s.pe}x` : '—'}</b>
        </div>
      )}
    </div>
  );
}

export default function ConfluenceAndDeepValueCard({
  portfolio = [],
  watchlist = [],
  onNavigateBuy,
  onSwitchTab,
}) {
  const [activeSubTab, setActiveSubTab] = useState('confluence'); // 'confluence' | 'net_cash'
  const [scanData, setScanData] = useState([]);
  const [loading, setLoading] = useState(true);

  // Bộ lọc tab Hội Tụ
  const [scope, setScope] = useState('ALL'); // 'ALL' | 'PORTFOLIO_WATCHLIST' | 'PORTFOLIO'

  // Bộ lọc tab Quét Tiền Mặt Ròng Graham
  const [excludeBanks, setExcludeBanks] = useState(true);
  const [onlyPositiveNetCash, setOnlyPositiveNetCash] = useState(false);
  const [onlyBelowBook, setOnlyBelowBook] = useState(false);
  const [minNetCashPct, setMinNetCashPct] = useState(-999);

  // Bộ lọc tab Quét Bán Tháo Quá Đà (Overreaction Scanner)
  const [minDrawdownPct, setMinDrawdownPct] = useState(10);
  const [requirePositiveEarnings, setRequirePositiveEarnings] = useState(true);
  const [minOverreactionRoe, setMinOverreactionRoe] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetchDeepValueScan()
      .then(res => {
        if (active && Array.isArray(res?.stocks)) {
          setScanData(res.stocks);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, []);

  const portfolioSymbols = useMemo(() => portfolio.map(p => p.symbol), [portfolio]);
  const watchlistSymbols = useMemo(() => watchlist.map(w => w.symbol), [watchlist]);

  const confluence = useMemo(
    () =>
      buildConfluenceMatrix(scanData, {
        portfolioSymbols,
        watchlistSymbols,
        scope,
      }),
    [scanData, portfolioSymbols, watchlistSymbols, scope]
  );

  const netCashResult = useMemo(
    () =>
      filterAndRankNetCashStocks(scanData, {
        excludeBanks,
        onlyPositiveNetCash,
        onlyBelowBook,
        minNetCashPct,
      }),
    [scanData, excludeBanks, onlyPositiveNetCash, onlyBelowBook, minNetCashPct]
  );

  const overreactionResult = useMemo(
    () =>
      scanOverreactionOpportunities(scanData, {
        minDrawdownPct,
        requirePositiveEarnings,
        minRoe: minOverreactionRoe,
      }),
    [scanData, minDrawdownPct, requirePositiveEarnings, minOverreactionRoe]
  );

  const openValuation = (sym) => {
    if (onSwitchTab) onSwitchTab('valuation', sym);
  };

  return (
    <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 sm:p-6 border border-gray-100 dark:border-slate-800 shadow-sm space-y-6 transition-colors">
      {/* HEADER & CHUYỂN ĐỔI 2 CÔNG CỤ */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-gray-100 dark:border-slate-800">
        <div>
          <span className="text-[11px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300 border border-indigo-200/80 dark:border-indigo-800">
            Cơ Hội Đầu Tư & Sàng Lọc
          </span>
          <h3 className="text-base sm:text-lg font-black text-gray-900 dark:text-white mt-1.5 flex items-center gap-2">
            <span>{activeSubTab === 'confluence' ? '🎯' : activeSubTab === 'net_cash' ? '💎' : '⚡'}</span>
            <span>
              {activeSubTab === 'confluence'
                ? 'Ma Trận Hội Tụ Cơ Bản × Kỹ Thuật (4 Góc Phần Tư)'
                : activeSubTab === 'net_cash'
                  ? 'Bộ Quét Tiền Mặt Ròng Graham (Net-Cash Deep Value)'
                  : 'Bộ Quét "Bán Tháo Quá Đà Trên Doanh Nghiệp Tốt" (Overreaction)'}
            </span>
          </h3>
          <p className="text-xs text-gray-500 dark:text-slate-400 mt-0.5">
            {activeSubTab === 'confluence'
              ? 'Kết hợp Biên An Toàn định giá (MoS %) với Xung lực Kỹ thuật (Tech Score) để định vị điểm giải ngân tối ưu'
              : activeSubTab === 'net_cash'
                ? 'Tìm các doanh nghiệp có Tiền mặt ròng lớn so với Vốn hóa và giao dịch dưới giá trị sổ sách (P/B < 1.0x)'
                : 'Săn các cổ phiếu bị bán tháo sâu từ đỉnh 52 tuần nhưng LNST vẫn tăng trưởng dương và cơ bản vững chắc'}
          </p>
        </div>

        <div className="inline-flex flex-wrap p-1 rounded-2xl bg-slate-100 dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700 text-xs self-start lg:self-auto shrink-0 gap-1">
          <button
            type="button"
            onClick={() => setActiveSubTab('confluence')}
            className={`px-3 py-2 rounded-xl font-extrabold transition-all cursor-pointer flex items-center gap-1.5 ${
              activeSubTab === 'confluence'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <span>🎯</span>
            <span>Hội Tụ 4G</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveSubTab('net_cash')}
            className={`px-3 py-2 rounded-xl font-extrabold transition-all cursor-pointer flex items-center gap-1.5 ${
              activeSubTab === 'net_cash'
                ? 'bg-purple-600 text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <span>💎</span>
            <span>Tiền Mặt Ròng</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveSubTab('overreaction')}
            className={`px-3 py-2 rounded-xl font-extrabold transition-all cursor-pointer flex items-center gap-1.5 ${
              activeSubTab === 'overreaction'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <span>⚡</span>
            <span>Bán Tháo Quá Đà</span>
          </button>
        </div>
      </div>

      {loading ? (
        <div className="py-12 text-center text-xs text-gray-400 animate-pulse">
          Đang quét kho dữ liệu định giá & BCTC...
        </div>
      ) : activeSubTab === 'confluence' ? (
        /* ════════════════════════════════════════════════════════════════
           TAB 1: MA TRẬN HỘI TỤ CƠ BẢN × KỸ THUẬT (4 GÓC PHẦN TƯ)
           ════════════════════════════════════════════════════════════════ */
        <div className="space-y-5">
          {/* Scope Selector */}
          <div className="flex items-center justify-between flex-wrap gap-3">
            <div className="inline-flex p-1 rounded-xl bg-gray-100 dark:bg-slate-800 border border-gray-200/80 dark:border-slate-700 text-xs font-bold">
              {[
                { id: 'ALL', label: `Toàn Kho (${scanData.length})` },
                { id: 'PORTFOLIO_WATCHLIST', label: 'Danh Mục + Theo Dõi' },
                { id: 'PORTFOLIO', label: `Chỉ Danh Mục (${portfolio.length})` },
              ].map(opt => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setScope(opt.id)}
                  className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                    scope === opt.id
                      ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-300 shadow-2xs'
                      : 'text-gray-600 dark:text-slate-400'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <span className="text-[11px] text-gray-400 dark:text-slate-500">
              ★ = Mã đang nắm giữ · Trục X: MoS ≥ +{MOS_THRESHOLD_DEFAULT}% (Rẻ) · Trục Y: Tech Score ≥ {TECH_THRESHOLD_DEFAULT} (Lên)
            </span>
          </div>

          {/* Biểu Đồ Scatter 4 Góc Phần Tư */}
          <div className="h-[310px] w-full bg-gray-50/70 dark:bg-slate-800/30 rounded-2xl p-3 border border-gray-100 dark:border-slate-800">
            {confluence.points.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-gray-400">
                Không có mã nào trong phạm vi lọc có đủ dữ liệu định giá & kỹ thuật.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <ScatterChart margin={{ top: 18, right: 24, bottom: 18, left: 6 }}>
                  <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
                  <XAxis
                    type="number"
                    dataKey="plotMos"
                    name="Biên an toàn (MoS %)"
                    unit="%"
                    tick={{ fontSize: 11 }}
                    domain={['auto', 'auto']}
                  />
                  <YAxis
                    type="number"
                    dataKey="plotTech"
                    name="Tech Score"
                    tick={{ fontSize: 11 }}
                    domain={[-100, 100]}
                  />
                  <ZAxis range={[90, 90]} />
                  <ReferenceLine
                    x={MOS_THRESHOLD_DEFAULT}
                    stroke="#6366f1"
                    strokeDasharray="4 4"
                    label={{ value: 'Rẻ (MoS ≥10%) →', position: 'top', fontSize: 10, fill: '#6366f1' }}
                  />
                  <ReferenceLine
                    y={TECH_THRESHOLD_DEFAULT}
                    stroke="#64748b"
                    strokeDasharray="4 4"
                    label={{ value: 'Kỹ thuật tích cực ↑', position: 'insideTopLeft', fontSize: 10, fill: '#64748b' }}
                  />
                  <Tooltip content={<ConfluenceTooltip />} cursor={{ strokeDasharray: '3 3' }} />
                  <Scatter
                    data={confluence.points}
                    onClick={entry => entry?.symbol && openValuation(entry.symbol)}
                    className="cursor-pointer"
                  >
                    {confluence.points.map(pt => (
                      <Cell
                        key={pt.symbol}
                        fill={pt.quadrant.color}
                        stroke={pt.inPortfolio ? '#1e1b4b' : '#ffffff'}
                        strokeWidth={pt.inPortfolio ? 2.5 : 1.5}
                      />
                    ))}
                    <LabelList
                      dataKey="symbol"
                      position="top"
                      style={{ fontSize: '10px', fontWeight: 800, fill: '#475569' }}
                    />
                  </Scatter>
                </ScatterChart>
              </ResponsiveContainer>
            )}
          </div>

          {/* 4 Thẻ Góc Phần Tư (2 x 2) */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {['GOLDEN_BUY', 'FALLING_KNIFE', 'MOMENTUM_HOLD', 'DANGER_EXIT'].map(qId => {
              const q = CONFLUENCE_QUADRANTS[qId];
              const list = confluence.buckets[qId] || [];
              return (
                <div key={qId} className={`p-4 rounded-2xl border space-y-2.5 ${q.cardClass}`}>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span>{q.icon}</span>
                      <h4 className="text-xs sm:text-sm font-extrabold text-gray-900 dark:text-slate-100">
                        {q.label}
                      </h4>
                    </div>
                    <span className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full ${q.badgeClass}`}>
                      {list.length} mã
                    </span>
                  </div>
                  <p className="text-[11px] text-gray-600 dark:text-slate-300 leading-relaxed">
                    {q.action}
                  </p>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {list.length === 0 ? (
                      <span className="text-[11px] text-gray-400 italic">Không có mã trong vùng này</span>
                    ) : (
                      list.map(s => (
                        <button
                          key={s.symbol}
                          type="button"
                          onClick={() => openValuation(s.symbol)}
                          className="inline-flex items-center gap-1.5 text-[11px] font-extrabold px-2.5 py-1 rounded-xl bg-white/90 dark:bg-slate-900/80 border border-gray-200/80 dark:border-slate-700 text-gray-800 dark:text-slate-100 hover:border-indigo-400 hover:text-indigo-600 transition-all cursor-pointer shadow-2xs"
                          title={`Mở định giá ${s.symbol} · MoS: ${s.marginOfSafety != null ? `${s.marginOfSafety}%` : 'N/A'} · Tech: ${s.techScore}`}
                        >
                          <span>{s.symbol}{s.inPortfolio ? ' ★' : ''}</span>
                          <span className="text-[10px] font-bold text-gray-400">
                            {s.marginOfSafety != null ? (s.marginOfSafety >= 0 ? `+${s.marginOfSafety}%` : `${s.marginOfSafety}%`) : '—'}
                          </span>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : activeSubTab === 'net_cash' ? (
        /* ════════════════════════════════════════════════════════════════
           TAB 2: BỘ QUÉT TIỀN MẶT RÒNG GRAHAM (NET-CASH DEEP VALUE SCANNER)
           ════════════════════════════════════════════════════════════════ */
        <div className="space-y-5">
          {/* 3 KPI Thống Kê Quét */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="p-4 rounded-2xl bg-purple-50/70 dark:bg-purple-950/25 border border-purple-200/70 dark:border-purple-900/60">
              <div className="text-[11px] font-bold uppercase text-purple-800 dark:text-purple-300">
                Tiền Mặt Ròng Dương (Phi NH)
              </div>
              <div className="text-xl font-black text-purple-700 dark:text-purple-300 mt-1">
                {netCashResult.stats.positiveNetCashCount} mã
              </div>
              <div className="text-[11px] text-gray-500 dark:text-slate-400 mt-0.5">
                Tiền & ĐT ngắn hạn &gt; Tổng nợ vay
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-blue-50/70 dark:bg-blue-950/25 border border-blue-200/70 dark:border-blue-900/60">
              <div className="text-[11px] font-bold uppercase text-blue-800 dark:text-blue-300">
                Dưới Giá Trị Sổ Sách (P/B &lt; 1x)
              </div>
              <div className="text-xl font-black text-blue-700 dark:text-blue-300 mt-1">
                {netCashResult.stats.belowBookCount} mã
              </div>
              <div className="text-[11px] text-gray-500 dark:text-slate-400 mt-0.5">
                Giao dịch chiết khấu so với vốn chủ
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-200/70 dark:border-emerald-900/60">
              <div className="text-[11px] font-bold uppercase text-emerald-800 dark:text-emerald-300">
                Quán Quân Tiền Mặt Ròng / VH
              </div>
              <div className="text-xl font-black text-emerald-700 dark:text-emerald-300 mt-1">
                {netCashResult.stats.topNetCashStock
                  ? `${netCashResult.stats.topNetCashStock.symbol} (${netCashResult.stats.topNetCashStock.netCashToMarketCapPct > 0 ? '+' : ''}${netCashResult.stats.topNetCashStock.netCashToMarketCapPct}%)`
                  : '—'}
              </div>
              <div className="text-[11px] text-gray-500 dark:text-slate-400 mt-0.5">
                {netCashResult.stats.topNetCashStock
                  ? `Tiền ròng: ${formatBn(netCashResult.stats.topNetCashStock.netCashBn)}`
                  : 'Trên toàn kho BCTC hiện có'}
              </div>
            </div>
          </div>

          {/* Thanh Bộ Lọc Nhanh */}
          <div className="flex flex-wrap items-center gap-2.5 p-3.5 rounded-2xl bg-gray-50 dark:bg-slate-800/60 border border-gray-200/70 dark:border-slate-700 text-xs">
            <label className="inline-flex items-center gap-1.5 font-bold text-gray-700 dark:text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={excludeBanks}
                onChange={e => setExcludeBanks(e.target.checked)}
                className="rounded text-purple-600 focus:ring-purple-500 cursor-pointer"
              />
              <span>Loại trừ Ngân hàng / Tài chính</span>
            </label>

            <label className="inline-flex items-center gap-1.5 font-bold text-gray-700 dark:text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={onlyPositiveNetCash}
                onChange={e => setOnlyPositiveNetCash(e.target.checked)}
                className="rounded text-purple-600 focus:ring-purple-500 cursor-pointer"
              />
              <span>Chỉ Tiền mặt ròng &gt; 0</span>
            </label>

            <label className="inline-flex items-center gap-1.5 font-bold text-gray-700 dark:text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={onlyBelowBook}
                onChange={e => setOnlyBelowBook(e.target.checked)}
                className="rounded text-purple-600 focus:ring-purple-500 cursor-pointer"
              />
              <span>Chỉ P/B &lt; 1.0x</span>
            </label>

            <div className="flex items-center gap-1.5 ml-auto">
              <span className="text-gray-500 font-semibold">Net Cash / VH:</span>
              <select
                value={minNetCashPct}
                onChange={e => setMinNetCashPct(Number(e.target.value))}
                className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-700 rounded-xl px-2.5 py-1 font-bold text-gray-800 dark:text-slate-200 cursor-pointer"
              >
                <option value={-999}>Tất cả</option>
                <option value={0}>≥ 0%</option>
                <option value={10}>≥ 10%</option>
                <option value={20}>≥ 20%</option>
                <option value={30}>≥ 30% (Siêu rẻ)</option>
              </select>
            </div>
          </div>

          {/* Bảng Kết Quả Quét */}
          <div className="overflow-x-auto rounded-2xl border border-gray-100 dark:border-slate-800">
            <table className="w-full text-xs">
              <thead className="bg-gray-50 dark:bg-slate-800/80 text-gray-500 dark:text-slate-400 uppercase text-[10px]">
                <tr>
                  <th className="text-left px-4 py-3">Mã CP</th>
                  <th className="text-left px-3 py-3">Phân Loại Graham</th>
                  <th className="text-right px-3 py-3">Vốn Hóa</th>
                  <th className="text-right px-3 py-3">Tiền &amp; ĐT NH</th>
                  <th className="text-right px-3 py-3">Tổng Nợ Vay</th>
                  <th className="text-right px-3 py-3">Tiền Mặt Ròng</th>
                  <th className="text-right px-3 py-3">Net Cash / VH</th>
                  <th className="text-right px-3 py-3">P/B</th>
                  <th className="text-right px-4 py-3">Thao Tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-slate-800">
                {netCashResult.items.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-8 text-center text-gray-400">
                      Không có mã nào thỏa mãn điều kiện lọc hiện tại. Hãy nới lỏng bộ lọc phía trên.
                    </td>
                  </tr>
                ) : (
                  netCashResult.items.map(s => (
                    <tr key={s.symbol} className="hover:bg-gray-50/80 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3">
                        <div className="font-black text-indigo-700 dark:text-indigo-300">{s.symbol}</div>
                        <div className="text-[10px] text-gray-400 truncate max-w-[110px]">{s.sector}</div>
                      </td>
                      <td className="px-3 py-3">
                        <span className={`inline-block text-[10px] font-extrabold px-2 py-0.5 rounded-full ${s.grahamTier.badgeClass}`}>
                          {s.grahamTier.label}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-right font-semibold text-gray-700 dark:text-slate-300">
                        {s.marketCapBn > 0 ? formatBn(s.marketCapBn) : '—'}
                      </td>
                      <td className="px-3 py-3 text-right text-emerald-600 dark:text-emerald-400 font-semibold">
                        {formatBn(s.cashTotalBn)}
                      </td>
                      <td className="px-3 py-3 text-right text-rose-500 font-semibold">
                        {formatBn(s.totalDebtBn)}
                      </td>
                      <td className={`px-3 py-3 text-right font-extrabold ${s.netCashBn >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'}`}>
                        {s.netCashBn >= 0 ? '+' : ''}{formatBn(s.netCashBn)}
                      </td>
                      <td className={`px-3 py-3 text-right font-black ${
                        s.netCashToMarketCapPct >= 20
                          ? 'text-purple-600 dark:text-purple-400'
                          : s.netCashToMarketCapPct > 0
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-gray-500'
                      }`}>
                        {s.netCashToMarketCapPct !== null
                          ? `${s.netCashToMarketCapPct >= 0 ? '+' : ''}${s.netCashToMarketCapPct}%`
                          : '—'}
                      </td>
                      <td className={`px-3 py-3 text-right font-bold ${s.pb && s.pb < 1 ? 'text-blue-600 dark:text-blue-400' : 'text-gray-700 dark:text-slate-300'}`}>
                        {s.pb ? `${s.pb}x` : '—'}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap space-x-1.5">
                        <button
                          type="button"
                          onClick={() => openValuation(s.symbol)}
                          className="text-[11px] font-bold px-2.5 py-1 rounded-xl bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 cursor-pointer"
                        >
                          Soi
                        </button>
                        {onNavigateBuy && (
                          <button
                            type="button"
                            onClick={() => onNavigateBuy(s.symbol, '', s.close ? String(s.close / 1000) : '')}
                            className="text-[11px] font-bold px-2.5 py-1 rounded-xl bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 cursor-pointer"
                          >
                            + Mua
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        /* ════════════════════════════════════════════════════════════════
           TAB 3: BỘ QUÉT "BÁN THÁO QUÁ ĐÀ TRÊN DOANH NGHIỆP TỐT" (OVERREACTION)
           ════════════════════════════════════════════════════════════════ */
        <div className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="p-4 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-200/70 dark:border-emerald-900/60">
              <div className="text-[11px] font-bold uppercase text-emerald-800 dark:text-emerald-300">
                Cơ Hội Bán Tháo Quá Đà
              </div>
              <div className="text-xl font-black text-emerald-700 dark:text-emerald-300 mt-1">
                {overreactionResult.stats.highOverreactionCount} mã
              </div>
              <div className="text-[11px] text-gray-500 dark:text-slate-400 mt-0.5">
                Giảm ≥15% từ đỉnh 52W nhưng LNST dương &amp; MoS tốt
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-rose-50/70 dark:bg-rose-950/25 border border-rose-200/70 dark:border-rose-900/60">
              <div className="text-[11px] font-bold uppercase text-rose-800 dark:text-rose-300">
                Cảnh Báo Giảm Có Lý Do
              </div>
              <div className="text-xl font-black text-rose-600 dark:text-rose-400 mt-1">
                {overreactionResult.stats.fundamentalDragCount} mã
              </div>
              <div className="text-[11px] text-gray-500 dark:text-slate-400 mt-0.5">
                Giảm sâu kèm tăng trưởng LNST âm (tránh bẫy giá trị)
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-indigo-50/70 dark:bg-indigo-950/25 border border-indigo-200/70 dark:border-indigo-900/60">
              <div className="text-[11px] font-bold uppercase text-indigo-800 dark:text-indigo-300">
                Ứng Viên Sáng Giá Nhất
              </div>
              <div className="text-xl font-black text-indigo-700 dark:text-indigo-300 mt-1">
                {overreactionResult.stats.topCandidate
                  ? `${overreactionResult.stats.topCandidate.symbol} (${overreactionResult.stats.topCandidate.overreactionScore}/100)`
                  : '—'}
              </div>
              <div className="text-[11px] text-gray-500 dark:text-slate-400 mt-0.5">
                {overreactionResult.stats.topCandidate
                  ? `Đỉnh 52W: ${overreactionResult.stats.topCandidate.drawdownFrom52wHighPct}% · LNST: ${overreactionResult.stats.topCandidate.earningsGrowthYoYPct >= 0 ? '+' : ''}${overreactionResult.stats.topCandidate.earningsGrowthYoYPct ?? '—'}%`
                  : 'Nới lỏng bộ lọc để xem thêm ứng viên'}
              </div>
            </div>
          </div>

          {/* Bộ lọc Overreaction */}
          <div className="flex flex-wrap items-center gap-3 p-3.5 rounded-2xl bg-gray-50 dark:bg-slate-800/60 border border-gray-200/70 dark:border-slate-700 text-xs">
            <div className="flex items-center gap-1.5">
              <span className="text-gray-500 font-semibold">Giảm từ đỉnh 52W:</span>
              <select
                value={minDrawdownPct}
                onChange={e => setMinDrawdownPct(Number(e.target.value))}
                className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-700 rounded-xl px-2.5 py-1 font-bold text-gray-800 dark:text-slate-200 cursor-pointer"
              >
                <option value={0}>Tất cả</option>
                <option value={10}>≥ 10%</option>
                <option value={15}>≥ 15%</option>
                <option value={20}>≥ 20%</option>
                <option value={30}>≥ 30%</option>
              </select>
            </div>

            <label className="inline-flex items-center gap-1.5 font-bold text-gray-700 dark:text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={requirePositiveEarnings}
                onChange={e => setRequirePositiveEarnings(e.target.checked)}
                className="rounded text-emerald-600 focus:ring-emerald-500 cursor-pointer"
              />
              <span>Bắt buộc LNST YoY &gt; 0%</span>
            </label>

            <div className="flex items-center gap-1.5 ml-auto">
              <span className="text-gray-500 font-semibold">ROE tối thiểu:</span>
              <select
                value={minOverreactionRoe}
                onChange={e => setMinOverreactionRoe(Number(e.target.value))}
                className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-700 rounded-xl px-2.5 py-1 font-bold text-gray-800 dark:text-slate-200 cursor-pointer"
              >
                <option value={0}>Tất cả</option>
                <option value={10}>≥ 10%</option>
                <option value={15}>≥ 15%</option>
              </select>
            </div>
          </div>

          {/* Bảng kết quả Overreaction */}
          <div className="overflow-x-auto rounded-2xl border border-gray-100 dark:border-slate-800">
            <table className="w-full text-xs">
              <thead className="bg-gray-50 dark:bg-slate-800/80 text-gray-500 dark:text-slate-400 uppercase text-[10px]">
                <tr>
                  <th className="text-left px-4 py-3">Mã CP</th>
                  <th className="text-left px-3 py-3">Tín Hiệu</th>
                  <th className="text-right px-3 py-3">Điểm Cơ Hội</th>
                  <th className="text-right px-3 py-3">Thị Giá / Đỉnh 52W</th>
                  <th className="text-right px-3 py-3">Giảm Từ Đỉnh</th>
                  <th className="text-right px-3 py-3">LNST YoY</th>
                  <th className="text-right px-3 py-3">ROE</th>
                  <th className="text-right px-3 py-3">Biên An Toàn</th>
                  <th className="text-right px-4 py-3">Thao Tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-slate-800">
                {overreactionResult.items.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-8 text-center text-gray-400">
                      Chưa có mã nào thỏa mãn ngưỡng lọc hiện tại. Hãy hạ ngưỡng giảm từ đỉnh 52W hoặc tắt lọc LNST.
                    </td>
                  </tr>
                ) : (
                  overreactionResult.items.map(s => (
                    <tr key={s.symbol} className="hover:bg-gray-50/80 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3">
                        <div className="font-black text-indigo-700 dark:text-indigo-300">{s.symbol}</div>
                        <div className="text-[10px] text-gray-400 truncate max-w-[110px]">{s.sector}</div>
                      </td>
                      <td className="px-3 py-3">
                        <span className={`inline-block text-[10px] font-extrabold px-2 py-0.5 rounded-full ${s.signal.badgeClass}`}>
                          {s.signal.label}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-right font-black text-indigo-600 dark:text-indigo-400">
                        {s.overreactionScore}/100
                      </td>
                      <td className="px-3 py-3 text-right">
                        <div className="font-bold text-gray-900 dark:text-white">{fmtMoney(s.close)}đ</div>
                        <div className="text-[10px] text-gray-400">Đỉnh: {fmtMoney(s.high52w)}đ</div>
                      </td>
                      <td className="px-3 py-3 text-right font-extrabold text-rose-500">
                        {s.drawdownFrom52wHighPct}%
                      </td>
                      <td className={`px-3 py-3 text-right font-extrabold ${s.earningsGrowthYoYPct > 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'}`}>
                        {s.earningsGrowthYoYPct !== null
                          ? `${s.earningsGrowthYoYPct >= 0 ? '+' : ''}${s.earningsGrowthYoYPct}%`
                          : '—'}
                      </td>
                      <td className="px-3 py-3 text-right font-bold text-gray-700 dark:text-slate-300">
                        {s.roe !== null ? `${s.roe}%` : '—'}
                      </td>
                      <td className={`px-3 py-3 text-right font-extrabold ${s.marginOfSafety >= 10 ? 'text-emerald-600 dark:text-emerald-400' : 'text-gray-500'}`}>
                        {s.marginOfSafety !== null
                          ? `${s.marginOfSafety >= 0 ? '+' : ''}${s.marginOfSafety}%`
                          : '—'}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap space-x-1.5">
                        <button
                          type="button"
                          onClick={() => openValuation(s.symbol)}
                          className="text-[11px] font-bold px-2.5 py-1 rounded-xl bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 cursor-pointer"
                        >
                          Soi
                        </button>
                        {onNavigateBuy && (
                          <button
                            type="button"
                            onClick={() => onNavigateBuy(s.symbol, '', s.close ? String(s.close / 1000) : '')}
                            className="text-[11px] font-bold px-2.5 py-1 rounded-xl bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 cursor-pointer"
                          >
                            + Mua
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
