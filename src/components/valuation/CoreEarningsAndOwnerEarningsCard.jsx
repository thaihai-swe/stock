import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  computeBuffettOwnerEarnings,
  decomposeEarningsGrowth,
} from '../../utils/earningsQualityDecomposer.js';
import { formatBn } from '../../utils/format.js';

const COLOR_STYLES = {
  emerald: {
    box: 'bg-emerald-50/80 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/70',
    badge: 'bg-emerald-600 text-white',
    title: 'text-emerald-900 dark:text-emerald-200',
  },
  indigo: {
    box: 'bg-indigo-50/80 dark:bg-indigo-950/30 border-indigo-200 dark:border-indigo-800/70',
    badge: 'bg-indigo-600 text-white',
    title: 'text-indigo-900 dark:text-indigo-200',
  },
  blue: {
    box: 'bg-blue-50/80 dark:bg-blue-950/30 border-blue-200 dark:border-blue-800/70',
    badge: 'bg-blue-600 text-white',
    title: 'text-blue-900 dark:text-blue-200',
  },
  amber: {
    box: 'bg-amber-50/80 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800/70',
    badge: 'bg-amber-500 text-white',
    title: 'text-amber-950 dark:text-amber-200',
  },
  rose: {
    box: 'bg-rose-50/80 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800/70',
    badge: 'bg-rose-600 text-white',
    title: 'text-rose-950 dark:text-rose-200',
  },
};

function OwnerEarningsTooltip({ active, payload, label }) {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="bg-white/95 dark:bg-slate-900/95 border border-gray-200 dark:border-slate-700 rounded-2xl p-3 shadow-lg text-xs space-y-1">
      <div className="font-extrabold text-gray-800 dark:text-slate-100 border-b border-gray-100 dark:border-slate-800 pb-1">
        Năm {label}
      </div>
      {payload.map(entry => (
        <div key={entry.dataKey} className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5 text-gray-600 dark:text-slate-300">
            <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: entry.color }} />
            {entry.name}
          </span>
          <b className="text-gray-900 dark:text-white">{formatBn(entry.value)}</b>
        </div>
      ))}
    </div>
  );
}

export default function CoreEarningsAndOwnerEarningsCard({
  financials,
  stockItem,
  symbol,
}) {
  const [activeTab, setActiveTab] = useState('decomposer'); // 'decomposer' | 'owner_earnings'
  const [selectedYear, setSelectedYear] = useState('');
  const [oeMode, setOeMode] = useState('maintenance'); // 'maintenance' | 'strict'

  // Quy đổi vốn hóa sang tỷ đồng (nếu market_cap_basic ở đơn vị VNĐ)
  const marketCapBn = useMemo(() => {
    const rawMc = Number(stockItem?.market_cap_basic || stockItem?.marketCap || 0);
    if (rawMc <= 0) return 0;
    return rawMc > 1e9 ? rawMc / 1e9 : rawMc;
  }, [stockItem]);

  const decomp = useMemo(
    () => decomposeEarningsGrowth(financials, { targetYear: selectedYear }),
    [financials, selectedYear]
  );

  const owner = useMemo(
    () => computeBuffettOwnerEarnings(financials, { marketCapBn }),
    [financials, marketCapBn]
  );

  if (!decomp.hasData && !owner.hasData) {
    return (
      <div className="p-6 text-center text-xs text-gray-500 dark:text-slate-400">
        Chưa đủ dữ liệu BCTC năm để phân rã lợi nhuận cốt lõi và tính Lợi nhuận Chủ sở hữu.
      </div>
    );
  }

  const decompStyle = COLOR_STYLES[decomp.verdict?.color] || COLOR_STYLES.blue;
  const ownerStyle = COLOR_STYLES[owner.profile?.color] || COLOR_STYLES.emerald;

  const maxAbsComponent = decomp.hasData
    ? Math.max(10, ...decomp.components.map(c => Math.abs(c.value)))
    : 100;

  return (
    <div className="space-y-5">
      {/* THANH CHUYỂN ĐỔI 2 CÔNG CỤ */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex p-1 rounded-2xl bg-slate-100 dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700 text-xs">
          <button
            type="button"
            onClick={() => setActiveTab('decomposer')}
            className={`px-3.5 py-2 rounded-xl font-extrabold transition-all cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'decomposer'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <span>🧬</span>
            <span>Phân Rã Lợi Nhuận (Core vs One-Off)</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('owner_earnings')}
            className={`px-3.5 py-2 rounded-xl font-extrabold transition-all cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'owner_earnings'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <span>💰</span>
            <span>Buffett Owner Earnings</span>
          </button>
        </div>

        {activeTab === 'decomposer' && decomp.hasData && decomp.availableYears.length > 1 && (
          <select
            value={decomp.currentYear}
            onChange={e => setSelectedYear(e.target.value)}
            className="text-xs font-bold bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl px-3 py-1.5 text-gray-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer self-start sm:self-auto"
          >
            {decomp.availableYears.map(y => (
              <option key={y} value={y}>So sánh Năm {y}</option>
            ))}
          </select>
        )}

        {activeTab === 'owner_earnings' && owner.hasData && (
          <div className="inline-flex p-1 rounded-xl bg-gray-100 dark:bg-slate-800 border border-gray-200/80 dark:border-slate-700 text-[11px] font-bold self-start sm:self-auto">
            <button
              type="button"
              onClick={() => setOeMode('maintenance')}
              className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                oeMode === 'maintenance'
                  ? 'bg-emerald-600 text-white'
                  : 'text-gray-600 dark:text-slate-300'
              }`}
            >
              Trừ CapEx Duy Trì
            </button>
            <button
              type="button"
              onClick={() => setOeMode('strict')}
              className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                oeMode === 'strict'
                  ? 'bg-emerald-600 text-white'
                  : 'text-gray-600 dark:text-slate-300'
              }`}
            >
              Trừ 100% CapEx
            </button>
          </div>
        )}
      </div>

      {/* ════════════════════════════════════════════════════════════════
          TAB 1: PHÂN RÃ NGUỒN GỐC TĂNG TRƯỞNG LỢI NHUẬN (CORE vs ONE-OFF)
         ════════════════════════════════════════════════════════════════ */}
      {activeTab === 'decomposer' && decomp.hasData && (
        <div className="space-y-4">
          {/* Verdict Banner */}
          <div className={`p-4 rounded-2xl border space-y-1.5 ${decompStyle.box}`}>
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-2 flex-wrap">
                <span className={`text-[11px] font-extrabold px-2.5 py-0.5 rounded-full ${decompStyle.badge}`}>
                  {decomp.verdict.label}
                </span>
                <span className="text-xs font-extrabold text-gray-700 dark:text-slate-300">
                  {symbol}: {decomp.baselineYear} → {decomp.currentYear}
                </span>
              </div>
              <span className={`text-sm font-black ${decomp.summary.deltaPBT >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'}`}>
                ΔLNTT: {decomp.summary.deltaPBT >= 0 ? '+' : ''}{formatBn(decomp.summary.deltaPBT)}
                {decomp.summary.pbtGrowthPct !== null ? ` (${decomp.summary.pbtGrowthPct >= 0 ? '+' : ''}${decomp.summary.pbtGrowthPct}%)` : ''}
              </span>
            </div>
            <p className={`text-xs leading-relaxed font-medium ${decompStyle.title}`}>
              {decomp.verdict.summary}
            </p>
          </div>

          {/* 3 Cấu Phần Cộng Gộp (Waterfall Breakdown) */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {decomp.components.map(c => {
              const isPos = c.value >= 0;
              const isNonCoreWarning = c.type === 'non_core' && c.sharePct !== null && c.sharePct > 40;
              const barPct = Math.min(100, Math.max(8, Math.round((Math.abs(c.value) / maxAbsComponent) * 100)));
              const barColor =
                c.type === 'non_core'
                  ? (isNonCoreWarning ? 'bg-rose-500' : 'bg-amber-500')
                  : (isPos ? 'bg-emerald-500' : 'bg-rose-500');

              return (
                <div
                  key={c.id}
                  className="p-4 rounded-2xl bg-gray-50/90 dark:bg-slate-800/50 border border-gray-200/70 dark:border-slate-700/80 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-gray-800 dark:text-slate-100">
                      {c.label}
                    </span>
                    {c.sharePct !== null && (
                      <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-700 text-gray-600 dark:text-slate-300">
                        {c.sharePct}% ΔLNTT
                      </span>
                    )}
                  </div>

                  <div className={`text-lg font-black ${isPos ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'}`}>
                    {isPos ? '+' : ''}{formatBn(c.value)}
                  </div>

                  <div className="h-2 w-full bg-gray-200/80 dark:bg-slate-700 rounded-full overflow-hidden">
                    <div className={`h-full rounded-full ${barColor}`} style={{ width: `${barPct}%` }} />
                  </div>

                  <p className="text-[11px] text-gray-500 dark:text-slate-400 leading-snug">
                    {c.desc}
                  </p>
                </div>
              );
            })}
          </div>

          {/* Tóm tắt tỷ trọng Cốt lõi vs Phi cốt lõi trong LNTT kỳ mới nhất */}
          <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div>
              <span className="text-gray-500 dark:text-slate-400">LNTT {decomp.currentYear}: </span>
              <b className="text-gray-900 dark:text-white">{formatBn(decomp.summary.pbt1)}</b>
            </div>
            <div>
              <span className="text-gray-500 dark:text-slate-400">HĐKD Cốt lõi: </span>
              <b className="text-emerald-600 dark:text-emerald-400">
                {formatBn(decomp.summary.coreOp1)} ({decomp.summary.coreShareOfPBT}%)
              </b>
            </div>
            <div>
              <span className="text-gray-500 dark:text-slate-400">Tài chính & Khác: </span>
              <b className="text-amber-600 dark:text-amber-400">
                {formatBn(decomp.summary.nonCore1)} ({decomp.summary.nonCoreShareOfPBT}%)
              </b>
            </div>
            <div>
              <span className="text-gray-500 dark:text-slate-400">Biên cốt lõi: </span>
              <b className="text-indigo-600 dark:text-indigo-400">
                {decomp.summary.coreMargin1Pct}% ({decomp.summary.coreMarginBps >= 0 ? '+' : ''}{decomp.summary.coreMarginBps} bps)
              </b>
            </div>
          </div>
        </div>
      )}

      {/* ════════════════════════════════════════════════════════════════
          TAB 2: LỢI NHUẬN CHỦ SỞ HỮU THỰC (WARREN BUFFETT OWNER EARNINGS)
         ════════════════════════════════════════════════════════════════ */}
      {activeTab === 'owner_earnings' && owner.hasData && (
        <div className="space-y-4">
          {/* Profile Banner */}
          <div className={`p-4 rounded-2xl border space-y-1.5 ${ownerStyle.box}`}>
            <div className="flex items-center gap-2 flex-wrap">
              <span className={`text-[11px] font-extrabold px-2.5 py-0.5 rounded-full ${ownerStyle.badge}`}>
                {owner.profile.label}
              </span>
              <span className="text-xs font-bold text-gray-600 dark:text-slate-300">
                Công thức Buffett 1986: LNST + Khấu hao − CapEx − ΔVốn lưu động
              </span>
            </div>
            <p className={`text-xs leading-relaxed font-medium ${ownerStyle.title}`}>
              {owner.profile.summary}
            </p>
          </div>

          {/* 4 KPI Strip */}
          {(() => {
            const lat = owner.latest;
            const activeOE = oeMode === 'maintenance' ? lat.maintenanceOwnerEarnings : lat.strictOwnerEarnings;
            const activeConv = oeMode === 'maintenance' ? lat.maintConversionPct : lat.strictConversionPct;
            const activeAvgConv = oeMode === 'maintenance'
              ? owner.averages.maintConversionPct
              : owner.averages.strictConversionPct;
            const activeYield = oeMode === 'maintenance'
              ? owner.valuation.maintYieldPct
              : owner.valuation.strictYieldPct;

            return (
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="p-3.5 rounded-2xl bg-gray-50/90 dark:bg-slate-800/60 border border-gray-200/70 dark:border-slate-700/80">
                  <div className="text-[11px] font-bold text-gray-500 dark:text-slate-400 uppercase">
                    Owner Earnings ({lat.year})
                  </div>
                  <div className={`text-lg font-black mt-1 ${activeOE >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'}`}>
                    {formatBn(activeOE)}
                  </div>
                  <div className="text-[11px] text-gray-400 mt-0.5">
                    LNST báo cáo: {formatBn(lat.netIncome)}
                  </div>
                </div>

                <div className="p-3.5 rounded-2xl bg-gray-50/90 dark:bg-slate-800/60 border border-gray-200/70 dark:border-slate-700/80">
                  <div className="text-[11px] font-bold text-gray-500 dark:text-slate-400 uppercase">
                    Chuyển Đổi Tiền (OE / LNST)
                  </div>
                  <div className="text-lg font-black text-indigo-600 dark:text-indigo-400 mt-1">
                    {activeConv !== null ? `${activeConv}%` : '—'}
                  </div>
                  <div className="text-[11px] text-gray-400 mt-0.5">
                    TB {owner.yearsCount} năm: <b>{activeAvgConv}%</b>
                  </div>
                </div>

                <div className="p-3.5 rounded-2xl bg-gray-50/90 dark:bg-slate-800/60 border border-gray-200/70 dark:border-slate-700/80">
                  <div className="text-[11px] font-bold text-gray-500 dark:text-slate-400 uppercase">
                    Tách CapEx ({lat.year})
                  </div>
                  <div className="text-lg font-black text-gray-900 dark:text-white mt-1">
                    {formatBn(lat.capex)}
                  </div>
                  <div className="text-[11px] text-gray-400 mt-0.5">
                    Duy trì: {formatBn(lat.maintenanceCapex)} · Mở rộng: <b className="text-indigo-500">{formatBn(lat.growthCapex)}</b>
                  </div>
                </div>

                <div className="p-3.5 rounded-2xl bg-gray-50/90 dark:bg-slate-800/60 border border-gray-200/70 dark:border-slate-700/80">
                  <div className="text-[11px] font-bold text-gray-500 dark:text-slate-400 uppercase">
                    Owner Earnings Yield
                  </div>
                  <div className="text-lg font-black text-amber-600 dark:text-amber-400 mt-1">
                    {activeYield !== null ? `${activeYield}%` : '—'}
                  </div>
                  <div className="text-[11px] text-gray-400 mt-0.5">
                    {owner.valuation.priceToMaintOE ? `P / Owner Earnings: ${owner.valuation.priceToMaintOE}x` : 'So với vốn hóa hiện tại'}
                  </div>
                </div>
              </div>
            );
          })()}

          {/* Biểu đồ Cột So Sánh LNST vs Owner Earnings qua nhiều năm */}
          <div className="h-[240px] w-full bg-gray-50/60 dark:bg-slate-800/30 rounded-2xl p-3 border border-gray-100 dark:border-slate-800">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={owner.series} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
                <XAxis dataKey="year" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} tickFormatter={v => `${Math.round(v).toLocaleString()}`} width={52} />
                <Tooltip content={<OwnerEarningsTooltip />} />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Bar dataKey="netIncome" name="LNST CĐ Mẹ" fill="#6366f1" radius={[6, 6, 0, 0]} />
                <Bar
                  dataKey={oeMode === 'maintenance' ? 'maintenanceOwnerEarnings' : 'strictOwnerEarnings'}
                  name={oeMode === 'maintenance' ? 'Owner Earnings (CapEx Duy Trì)' : 'Owner Earnings (100% CapEx)'}
                  fill="#10b981"
                  radius={[6, 6, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>

          {/* Bảng giải phẫu từng năm */}
          <div className="overflow-x-auto rounded-2xl border border-gray-100 dark:border-slate-800">
            <table className="w-full text-xs">
              <thead className="bg-gray-50 dark:bg-slate-800/80 text-gray-500 dark:text-slate-400 uppercase text-[10px]">
                <tr>
                  <th className="text-left px-3 py-2.5">Năm</th>
                  <th className="text-right px-3 py-2.5">LNST CĐ Mẹ</th>
                  <th className="text-right px-3 py-2.5">+ Khấu hao</th>
                  <th className="text-right px-3 py-2.5">− CapEx {oeMode === 'maintenance' ? '(Duy trì)' : '(Tổng)'}</th>
                  <th className="text-right px-3 py-2.5">− ΔVốn LĐ</th>
                  <th className="text-right px-3 py-2.5 font-extrabold text-emerald-700 dark:text-emerald-400">= Owner Earnings</th>
                  <th className="text-right px-3 py-2.5">OE / LNST</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-slate-800">
                {[...owner.series].reverse().map(r => {
                  const usedCapex = oeMode === 'maintenance' ? r.maintenanceCapex : r.capex;
                  const usedOE = oeMode === 'maintenance' ? r.maintenanceOwnerEarnings : r.strictOwnerEarnings;
                  const usedConv = oeMode === 'maintenance' ? r.maintConversionPct : r.strictConversionPct;
                  return (
                    <tr key={r.year} className="hover:bg-gray-50/70 dark:hover:bg-slate-800/40">
                      <td className="px-3 py-2.5 font-extrabold text-gray-800 dark:text-slate-200">{r.year}</td>
                      <td className="px-3 py-2.5 text-right font-semibold">{formatBn(r.netIncome)}</td>
                      <td className="px-3 py-2.5 text-right text-emerald-600 dark:text-emerald-400">+{formatBn(r.depreciation)}</td>
                      <td className="px-3 py-2.5 text-right text-rose-500">−{formatBn(usedCapex)}</td>
                      <td className={`px-3 py-2.5 text-right ${r.deltaWorkingCapital > 0 ? 'text-rose-500' : 'text-emerald-600 dark:text-emerald-400'}`}>
                        {r.deltaWorkingCapital > 0 ? `−${formatBn(r.deltaWorkingCapital)}` : `+${formatBn(Math.abs(r.deltaWorkingCapital))}`}
                      </td>
                      <td className={`px-3 py-2.5 text-right font-extrabold ${usedOE >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'}`}>
                        {formatBn(usedOE)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-bold text-indigo-600 dark:text-indigo-400">
                        {usedConv !== null ? `${usedConv}%` : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
