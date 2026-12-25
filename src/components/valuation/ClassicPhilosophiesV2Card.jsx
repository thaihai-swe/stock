import { useMemo, useState } from 'react';
import { Award, CheckCircle2, Compass, Shield, TrendingUp, XCircle, Zap } from 'lucide-react';
import { Badge, Card } from '../../shared/ui/index.js';

export default function ClassicPhilosophiesV2Card({
  currentStock = {},
  financials = null,
  valuation = {},
  symbol = '',
}) {
  const [filter, setFilter] = useState('all'); // 'all' | 'passed' | 'failed'

  const valData = valuation || currentStock?.valuation || financials?.valuationMultiples || {};
  const closePrice = Number(currentStock?.close || valData.close || 0);
  const pe = Number(valData.pe || currentStock?.valuation?.pe || currentStock?.pe || 0);
  const pb = Number(valData.pb || currentStock?.valuation?.pb || currentStock?.pb || 0);
  const roe = Number(currentStock?.profitability?.roe ?? financials?.financialRatios?.profitability?.roe ?? 0);
  const roa = Number(currentStock?.profitability?.roa ?? financials?.financialRatios?.profitability?.roa ?? 0);
  const roic = Number(currentStock?.profitability?.roic ?? financials?.financialRatios?.profitability?.roic ?? (roe > 0 ? roe * 0.8 : 0));
  const netMargin = Number(currentStock?.profitability?.netMargin ?? financials?.financialRatios?.profitability?.netMargin ?? 0);
  const grossMargin = Number(currentStock?.profitability?.grossMargin ?? financials?.financialRatios?.profitability?.grossMargin ?? 0);
  const debtToEquity = Number(currentStock?.health?.debtToEquity ?? financials?.financialRatios?.leverage?.debtToEquity ?? 0);
  const currentRatio = Number(currentStock?.health?.currentRatio ?? financials?.financialRatios?.liquidity?.currentRatio ?? 1.2);

  const high52w = Number(currentStock?.technicals?.high52w || 0);
  const pctFrom52wHigh = Number(
    currentStock?.technicals?.percentFrom52wHigh ??
      (high52w > 0 && closePrice > 0 ? ((closePrice - high52w) / high52w) * 100 : -10)
  );

  const quarterly = financials?.quarterly || [];
  const qLatest = quarterly.length > 0 ? quarterly[quarterly.length - 1] : null;
  const qPriorYear = quarterly.length >= 5 ? quarterly[quarterly.length - 5] : (quarterly.length >= 4 ? quarterly[0] : null);

  const revYoY = qLatest?.revenue && qPriorYear?.revenue && qPriorYear.revenue > 0
    ? Number((((qLatest.revenue - qPriorYear.revenue) / qPriorYear.revenue) * 100).toFixed(1))
    : Number(financials?.cagr?.revenueCagr3Y ?? 0);

  const epsYoY = qLatest?.netIncome && qPriorYear?.netIncome && qPriorYear.netIncome > 0
    ? Number((((qLatest.netIncome - qPriorYear.netIncome) / qPriorYear.netIncome) * 100).toFixed(1))
    : Number(financials?.cagr?.epsCagr3Y ?? financials?.cagr?.netIncomeCagr3Y ?? 0);

  const epsCagr = Number(financials?.cagr?.epsCagr3Y ?? financials?.cagr?.netIncomeCagr3Y ?? 0);
  const peg = epsCagr > 0 && pe > 0 ? pe / epsCagr : null;
  const fcf = Number(financials?.cashflowHealth?.latestFcf ?? qLatest?.freeCashFlow ?? 0);
  const cfo = Number(qLatest?.operatingCashFlow ?? 0);

  const philosophies = useMemo(() => {
    const build = (id, name, subtitle, icon, criteria) => {
      const passCount = criteria.filter(c => c.passed).length;
      return { id, name, subtitle, icon, criteria, passCount, total: criteria.length, passed: passCount >= 4 };
    };

    return [
      build('buffett', 'Warren Buffett', 'Hào kinh tế (Moat) & chất lượng sinh lời', Award, [
        { label: 'ROE ≥ 15%', actual: `${roe.toFixed(1)}%`, passed: roe >= 15 },
        { label: 'ROIC ≥ 12% (hoặc ROA ≥ 7%)', actual: `${roic.toFixed(1)}%`, passed: roic >= 12 || roa >= 7 },
        { label: 'Biên ròng ≥ 10% (hoặc Biên gộp ≥ 20%)', actual: `${netMargin.toFixed(1)}%`, passed: netMargin >= 10 || grossMargin >= 20 },
        { label: 'Đòn bẩy D/E ≤ 0.8x', actual: `${debtToEquity.toFixed(2)}x`, passed: debtToEquity <= 0.8 },
        { label: 'Dòng tiền CFO / FCF dương', actual: fcf > 0 ? 'FCF dương' : (cfo > 0 ? 'CFO dương' : 'Âm'), passed: fcf > 0 || cfo > 0 },
      ]),
      build('graham', 'Benjamin Graham', 'Giá trị cổ điển & biên an toàn', Shield, [
        { label: 'P/E hợp lý (0 < P/E ≤ 15x)', actual: `${pe.toFixed(1)}x`, passed: pe > 0 && pe <= 15 },
        { label: 'P/B hấp dẫn (0 < P/B ≤ 1.5x)', actual: `${pb.toFixed(2)}x`, passed: pb > 0 && pb <= 1.5 },
        { label: 'Tích số Graham (P/E × P/B ≤ 22.5)', actual: (pe * pb).toFixed(1), passed: pe > 0 && pb > 0 && pe * pb <= 22.5 },
        { label: 'Đòn bẩy D/E ≤ 1.0x', actual: `${debtToEquity.toFixed(2)}x`, passed: debtToEquity <= 1.0 },
        { label: 'Thanh toán hiện hành ≥ 1.3x', actual: `${currentRatio.toFixed(2)}x`, passed: currentRatio >= 1.3 },
      ]),
      build('lynch', 'Peter Lynch (GARP)', 'Tăng trưởng hợp lý so với giá (PEG)', Compass, [
        { label: 'PEG ≤ 1.2 (P/E / Tăng trưởng EPS)', actual: peg != null ? `${peg.toFixed(2)}` : '—', passed: peg != null && peg <= 1.2 },
        { label: 'Tăng trưởng EPS 3Y ≥ 12%', actual: `${epsCagr >= 0 ? '+' : ''}${epsCagr.toFixed(1)}%`, passed: epsCagr >= 12 },
        { label: 'P/E hợp lý (≤ 20x)', actual: `${pe.toFixed(1)}x`, passed: pe > 0 && pe <= 20 },
        { label: 'ROE ≥ 14%', actual: `${roe.toFixed(1)}%`, passed: roe >= 14 },
        { label: 'Nợ vay an toàn (D/E ≤ 1.0x)', actual: `${debtToEquity.toFixed(2)}x`, passed: debtToEquity <= 1.0 },
      ]),
      build('canslim', "William O'Neil (CANSLIM)", 'Tăng trưởng bứt phá & động lượng giá', Zap, [
        { label: 'EPS quý gần nhất YoY ≥ 20%', actual: `${epsYoY >= 0 ? '+' : ''}${epsYoY.toFixed(1)}%`, passed: epsYoY >= 20 },
        { label: 'Doanh thu quý YoY ≥ 15%', actual: `${revYoY >= 0 ? '+' : ''}${revYoY.toFixed(1)}%`, passed: revYoY >= 15 },
        { label: 'Giá cách đỉnh 52W ≤ 15%', actual: `${pctFrom52wHigh.toFixed(1)}%`, passed: pctFrom52wHigh >= -15 },
        { label: 'ROE ≥ 17%', actual: `${roe.toFixed(1)}%`, passed: roe >= 17 },
        { label: 'Tăng trưởng EPS 3Y ≥ 15%', actual: `${epsCagr >= 0 ? '+' : ''}${epsCagr.toFixed(1)}%`, passed: epsCagr >= 15 },
      ]),
    ];
  }, [pe, pb, roe, roa, roic, netMargin, grossMargin, debtToEquity, currentRatio, pctFrom52wHigh, revYoY, epsYoY, epsCagr, peg, fcf, cfo]);

  const passedTotal = philosophies.filter(p => p.passed).length;
  const visible = philosophies.filter(p => (filter === 'passed' ? p.passed : filter === 'failed' ? !p.passed : true));

  return (
    <Card
      title={`Thẩm Định 4 Triết Lý Đầu Tư Kinh Điển (${symbol})`}
      subtitle="Đánh giá mức độ phù hợp theo Warren Buffett, Benjamin Graham, Peter Lynch và CANSLIM"
      icon={TrendingUp}
      badge={<Badge tone={passedTotal >= 2 ? 'positive' : 'neutral'}>Đạt {passedTotal}/4 triết lý</Badge>}
      action={
        <div className="inline-flex p-0.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-[11px] font-bold">
          {[
            { id: 'all', label: 'Tất cả' },
            { id: 'passed', label: 'Đạt chuẩn' },
            { id: 'failed', label: 'Chưa đạt' },
          ].map(t => (
            <button
              key={t.id}
              type="button"
              onClick={() => setFilter(t.id)}
              className={`px-2 py-1 rounded-lg cursor-pointer transition-colors ${
                filter === t.id
                  ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-300 shadow-2xs'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      }
    >
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {visible.map(p => {
          const Icon = p.icon;
          return (
            <div
              key={p.id}
              className={`p-4 rounded-xl border space-y-3 ${
                p.passed
                  ? 'bg-emerald-50/40 dark:bg-emerald-950/15 border-emerald-200/80 dark:border-emerald-900/50'
                  : 'bg-slate-50/70 dark:bg-slate-800/40 border-slate-200/70 dark:border-slate-700/60'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                    p.passed
                      ? 'bg-emerald-100 dark:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300'
                      : 'bg-slate-200/70 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                  }`}>
                    <Icon className="w-4 h-4" />
                  </span>
                  <div>
                    <div className="text-xs font-extrabold text-slate-900 dark:text-white">{p.name}</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">{p.subtitle}</div>
                  </div>
                </div>
                <Badge tone={p.passed ? 'positive' : 'neutral'}>
                  {p.passCount}/{p.total}
                </Badge>
              </div>

              <div className="space-y-1.5 pt-1 border-t border-slate-200/60 dark:border-slate-700/60">
                {p.criteria.map((c, idx) => (
                  <div key={idx} className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300 min-w-0">
                      {c.passed ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                      ) : (
                        <XCircle className="w-3.5 h-3.5 text-slate-300 dark:text-slate-600 shrink-0" />
                      )}
                      <span className="truncate">{c.label}</span>
                    </span>
                    <span className={`font-bold tabular-nums shrink-0 ${
                      c.passed ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-400'
                    }`}>
                      {c.actual}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </Card>
  );
}
