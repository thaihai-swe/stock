import { useMemo, useState } from 'react';
import { Activity, FlaskConical, ShieldAlert, TrendingDown, TrendingUp } from 'lucide-react';
import { Badge, Card, EmptyState, Metric } from '../../shared/ui/index.js';
import { simulateMarketShock } from '../../utils/scenarioAnalytics.js';
import { fmtMoney } from '../../utils/format.js';

const SHOCK_PRESETS = [
  { label: 'Sập -20%', value: -20 },
  { label: 'Chỉnh -10%', value: -10 },
  { label: 'Rung -5%', value: -5 },
  { label: 'Tăng +10%', value: 10 },
  { label: 'Bùng nổ +20%', value: 20 },
];

export default function PortfolioWhatIfV2Card({
  portfolio = [],
  marketPrices = {},
  fundamentalsMap = {},
  cashBalance = 0,
  privacyMode = false,
  onSelectSymbol,
}) {
  const [vnindexShockPct, setVnindexShockPct] = useState(-10);
  const maskMoney = (v, prefix = '') => (privacyMode ? '••••••đ' : `${prefix}${fmtMoney(Math.round(v || 0))}đ`);

  const activePortfolio = useMemo(
    () => portfolio.filter(p => p && p.symbol && p.totalQty > 0),
    [portfolio]
  );

  const shock = useMemo(
    () =>
      simulateMarketShock({
        portfolio: activePortfolio,
        marketPrices,
        fundamentalsMap,
        cashBalance,
        vnindexChangePct: vnindexShockPct,
      }),
    [activePortfolio, marketPrices, fundamentalsMap, cashBalance, vnindexShockPct]
  );

  if (activePortfolio.length === 0) {
    return (
      <Card title="Mô Phỏng Sốc Thị Trường (What-If Simulator)" icon={FlaskConical}>
        <EmptyState icon={FlaskConical} title="Chưa có vị thế nắm giữ để chạy mô phỏng What-If" />
      </Card>
    );
  }

  const { summary = {}, items = [] } = shock || {};

  return (
    <Card
      title="Mô Phỏng Kịch Bản Sốc Thị Trường (What-If Beta)"
      subtitle="Ước tính biến động NAV và từng mã khi VN-Index biến động mạnh theo hệ số Beta"
      icon={FlaskConical}
      badge={<Badge tone="brand">Beta danh mục: {summary.portfolioBeta ?? 1.0}x</Badge>}
    >
      <div className="space-y-5">
        {/* Thanh trượt & Presets Sốc VN-Index */}
        <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-700/60 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
              Giả định biến động VN-Index:
              <span className={`ml-2 text-sm font-black ${vnindexShockPct >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'}`}>
                {vnindexShockPct >= 0 ? '+' : ''}{vnindexShockPct}%
              </span>
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              {SHOCK_PRESETS.map(p => (
                <button
                  key={p.value}
                  type="button"
                  onClick={() => setVnindexShockPct(p.value)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                    vnindexShockPct === p.value
                      ? p.value < 0
                        ? 'bg-rose-600 text-white'
                        : 'bg-emerald-600 text-white'
                      : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-indigo-400'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          <input
            type="range"
            min="-30"
            max="30"
            step="1"
            value={vnindexShockPct}
            onChange={e => setVnindexShockPct(Number(e.target.value))}
            className="w-full accent-indigo-600 cursor-pointer"
          />
          <div className="flex justify-between text-[10px] text-slate-400 font-semibold">
            <span>-30% (Khủng hoảng)</span>
            <span>0%</span>
            <span>+30% (Bùng nổ)</span>
          </div>
        </div>

        {/* 3 KPI Dự Phóng */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <Metric
            label="NAV Dự Phóng Sau Sốc"
            value={maskMoney(summary.projectedNav)}
            delta={`${summary.navImpactPct >= 0 ? '+' : ''}${summary.navImpactPct}% NAV`}
            deltaTone={summary.navImpactPct >= 0 ? 'positive' : 'negative'}
            subtext={`Hiện tại: ${maskMoney(summary.currentNav)}`}
            icon={Activity}
          />
          <Metric
            label="Tác Động Lên Cổ Phiếu"
            value={maskMoney(summary.totalDeltaVal, summary.totalDeltaVal >= 0 ? '+' : '')}
            delta={`${summary.stockImpactPct >= 0 ? '+' : ''}${summary.stockImpactPct}%`}
            deltaTone={summary.totalDeltaVal >= 0 ? 'positive' : 'negative'}
            subtext={`Đệm tiền mặt: ${maskMoney(summary.cashBalance)}`}
            icon={summary.totalDeltaVal >= 0 ? TrendingUp : TrendingDown}
          />
          <Metric
            label={vnindexShockPct <= 0 ? 'Mã Chịu Tác Động Mạnh Nhất' : 'Mã Hưởng Lợi Mạnh Nhất'}
            value={shock.hardestHit ? shock.hardestHit.symbol : '—'}
            delta={shock.hardestHit ? `${shock.hardestHit.projectedChangePct >= 0 ? '+' : ''}${shock.hardestHit.projectedChangePct}%` : null}
            deltaTone={vnindexShockPct <= 0 ? 'negative' : 'positive'}
            subtext={shock.hardestHit ? `Beta ${shock.hardestHit.beta}x · ${maskMoney(shock.hardestHit.deltaVal, shock.hardestHit.deltaVal >= 0 ? '+' : '')}` : ''}
            icon={ShieldAlert}
          />
        </div>

        {/* Bảng tác động từng mã */}
        <div className="overflow-x-auto rounded-xl border border-slate-100 dark:border-slate-800">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-500 dark:text-slate-400 uppercase text-[10px] border-b border-slate-100 dark:border-slate-800">
              <tr>
                <th className="text-left px-3.5 py-2.5">Mã CP</th>
                <th className="text-right px-3 py-2.5">Beta</th>
                <th className="text-right px-3 py-2.5">Giá dự phóng</th>
                <th className="text-right px-3 py-2.5">Biến động</th>
                <th className="text-right px-3.5 py-2.5">Tác động tiền</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {items.map(it => (
                <tr key={it.symbol} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                  <td className="px-3.5 py-2.5">
                    <button
                      type="button"
                      onClick={() => onSelectSymbol && onSelectSymbol(it.symbol)}
                      className="font-extrabold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                    >
                      {it.symbol}
                    </button>
                  </td>
                  <td className="px-3 py-2.5 text-right font-semibold tabular-nums">{it.beta}x</td>
                  <td className="px-3 py-2.5 text-right font-semibold tabular-nums">{fmtMoney(it.projectedPrice)}đ</td>
                  <td className={`px-3 py-2.5 text-right font-bold tabular-nums ${it.projectedChangePct >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'}`}>
                    {it.projectedChangePct >= 0 ? '+' : ''}{it.projectedChangePct}%
                  </td>
                  <td className={`px-3.5 py-2.5 text-right font-extrabold tabular-nums ${it.deltaVal >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'}`}>
                    {maskMoney(it.deltaVal, it.deltaVal >= 0 ? '+' : '')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </Card>
  );
}
