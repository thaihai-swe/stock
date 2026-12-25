import { useMemo } from 'react';
import { Microscope, Scale, ShieldCheck, TrendingUp } from 'lucide-react';
import { Badge, Card, EmptyState, Metric } from '../../shared/ui/index.js';
import { computePortfolioFundamentalXRay } from '../../utils/portfolioXRay.js';

export default function PortfolioXRayV2Card({
  portfolio = [],
  marketPrices = {},
  fundamentalsMap = {},
  onSelectSymbol,
}) {
  const xray = useMemo(
    () => computePortfolioFundamentalXRay({ portfolio, marketPrices, fundamentalsMap }),
    [portfolio, marketPrices, fundamentalsMap]
  );

  const { items = [], summary = {} } = xray || {};

  if (!portfolio || portfolio.length === 0) {
    return (
      <Card title="X-Ray Cơ Bản Toàn Danh Mục" icon={Microscope}>
        <EmptyState icon={Microscope} title="Chưa có cổ phiếu trong danh mục để soi X-Ray" />
      </Card>
    );
  }

  const cheapW = Number(summary.cheapWeight || 0);
  const fairW = Number(summary.fairWeight || 0);
  const expW = Number(summary.expensiveWeight || 0);

  return (
    <Card
      title="X-Ray Cơ Bản Toàn Danh Mục vs VN-Index"
      subtitle={summary.verdict || 'Định giá P/E, P/B, ROE và Biên an toàn gia quyền theo tỷ trọng danh mục'}
      icon={Microscope}
      badge={
        <Badge tone={summary.verdictTone === 'good' ? 'positive' : summary.verdictTone === 'warning' ? 'warning' : 'info'}>
          Độ phủ: {summary.coveragePct || 0}% vốn
        </Badge>
      }
    >
      <div className="space-y-5">
        {/* 4 KPI Gia Quyền */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <Metric
            label="P/E Gia Quyền"
            value={summary.portfolioPE != null ? `${summary.portfolioPE}x` : '—'}
            delta={summary.peVsVnindexPct != null ? `${summary.peVsVnindexPct >= 0 ? '+' : ''}${summary.peVsVnindexPct}% vs VNI` : null}
            deltaTone={summary.peVsVnindexPct != null ? (summary.peVsVnindexPct <= 0 ? 'positive' : 'warning') : 'neutral'}
            subtext={`VN-Index: ${summary.benchPE || 13.5}x`}
            icon={Scale}
          />
          <Metric
            label="P/B Gia Quyền"
            value={summary.portfolioPB != null ? `${summary.portfolioPB}x` : '—'}
            delta={summary.pbVsVnindexPct != null ? `${summary.pbVsVnindexPct >= 0 ? '+' : ''}${summary.pbVsVnindexPct}% vs VNI` : null}
            deltaTone={summary.pbVsVnindexPct != null ? (summary.pbVsVnindexPct <= 0 ? 'positive' : 'warning') : 'neutral'}
            subtext={`VN-Index: ${summary.benchPB || 1.7}x`}
          />
          <Metric
            label="ROE Gia Quyền"
            value={summary.portfolioROE != null ? `${summary.portfolioROE}%` : '—'}
            delta={summary.roeVsVnindexPts != null ? `${summary.roeVsVnindexPts >= 0 ? '+' : ''}${summary.roeVsVnindexPts} pts` : null}
            deltaTone={summary.roeVsVnindexPts != null ? (summary.roeVsVnindexPts >= 0 ? 'positive' : 'warning') : 'neutral'}
            subtext={`VN-Index: ${summary.benchROE || 13.5}%`}
            icon={TrendingUp}
          />
          <Metric
            label="Biên An Toàn (MoS TB)"
            value={summary.portfolioMoS != null ? `${summary.portfolioMoS >= 0 ? '+' : ''}${summary.portfolioMoS}%` : '—'}
            deltaTone={summary.portfolioMoS != null ? (summary.portfolioMoS >= 10 ? 'positive' : summary.portfolioMoS < 0 ? 'negative' : 'info') : 'neutral'}
            subtext={summary.portfolioDivYield != null ? `Cổ tức TB: ${summary.portfolioDivYield}%` : 'Hội tụ 10 mô hình'}
            icon={ShieldCheck}
          />
        </div>

        {/* Thanh Phân Bổ 3 Vùng Định Giá */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 dark:text-slate-400 flex-wrap gap-2">
            <span>Phân bổ theo vùng định giá:</span>
            <div className="flex items-center gap-3">
              <span className="text-emerald-600 dark:text-emerald-400">Rẻ: {cheapW.toFixed(0)}%</span>
              <span className="text-indigo-600 dark:text-indigo-400">Hợp lý: {fairW.toFixed(0)}%</span>
              <span className="text-rose-500">Đắt: {expW.toFixed(0)}%</span>
            </div>
          </div>
          <div className="h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden flex">
            {cheapW > 0 && <div className="bg-emerald-500 h-full" style={{ width: `${cheapW}%` }} />}
            {fairW > 0 && <div className="bg-indigo-500 h-full" style={{ width: `${fairW}%` }} />}
            {expW > 0 && <div className="bg-rose-500 h-full" style={{ width: `${expW}%` }} />}
          </div>
        </div>

        {/* Bảng X-Ray từng mã */}
        <div className="overflow-x-auto rounded-xl border border-slate-100 dark:border-slate-800">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-500 dark:text-slate-400 uppercase text-[10px] border-b border-slate-100 dark:border-slate-800">
              <tr>
                <th className="text-left px-3.5 py-2.5">Mã CP</th>
                <th className="text-right px-3 py-2.5">Tỷ trọng</th>
                <th className="text-right px-3 py-2.5">P/E</th>
                <th className="text-right px-3 py-2.5">P/B</th>
                <th className="text-right px-3 py-2.5">ROE</th>
                <th className="text-right px-3 py-2.5">MoS</th>
                <th className="text-right px-3.5 py-2.5">Vùng giá</th>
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
                  <td className="px-3 py-2.5 text-right font-semibold tabular-nums">{it.weightPct}%</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{it.pe != null ? `${it.pe.toFixed(1)}x` : '—'}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{it.pb != null ? `${it.pb.toFixed(2)}x` : '—'}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums font-semibold">
                    {it.roe != null ? `${it.roe.toFixed(1)}%` : '—'}
                  </td>
                  <td className={`px-3 py-2.5 text-right font-bold tabular-nums ${
                    it.mos == null ? 'text-slate-400' : it.mos >= 10 ? 'text-emerald-600 dark:text-emerald-400' : it.mos < 0 ? 'text-rose-500' : 'text-slate-600 dark:text-slate-300'
                  }`}>
                    {it.mos != null ? `${it.mos >= 0 ? '+' : ''}${it.mos}%` : '—'}
                  </td>
                  <td className="px-3.5 py-2.5 text-right">
                    <Badge tone={it.valuationZone === 'cheap' ? 'positive' : it.valuationZone === 'expensive' ? 'negative' : it.valuationZone === 'fair' ? 'info' : 'neutral'}>
                      {it.valuationZone === 'cheap' ? 'Rẻ' : it.valuationZone === 'expensive' ? 'Đắt' : it.valuationZone === 'fair' ? 'Hợp lý' : 'Chưa rõ'}
                    </Badge>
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
