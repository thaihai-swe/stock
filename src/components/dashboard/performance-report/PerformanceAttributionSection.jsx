import { fmtMoney, plColor } from '../../../utils/format.js';

function fmtShortVnd(val) {
  const abs = Math.abs(val || 0);
  const sign = val > 0 ? '+' : val < 0 ? '-' : '';
  if (abs >= 1e9) return `${sign}${(abs / 1e9).toFixed(2)} tỷ`;
  if (abs >= 1e6) return `${sign}${(abs / 1e6).toFixed(1)}tr`;
  return `${sign}${fmtMoney(abs)}đ`;
}

export default function PerformanceAttributionSection({
  attribution = {},
  snapshot = {},
  onSelectSymbolModal,
}) {
  const contributors = attribution.contributors || [];
  const detractors = attribution.detractors || [];
  const sectorAttribution = attribution.sectorAttribution || [];
  const topHoldings = snapshot.topHoldings || [];
  const valuation = snapshot.valuation || {};

  const maxSectorAbs = Math.max(
    1,
    ...sectorAttribution.map(s => Math.abs(s.contributionPct || 0))
  );

  return (
    <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      {/* 6A. Phân Rã Đóng Góp Hiệu Suất (6 cột) */}
      <div className="lg:col-span-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 sm:p-6 space-y-4">
        <div>
          <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
            Phân Rã Đóng Góp Hiệu Suất (Attribution)
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Mã cổ phiếu đóng góp tích cực nhất và kéo lùi nhiều nhất vào tổng lợi nhuận kỳ (điểm % vốn).
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {/* Top Đóng góp dương */}
          <div className="space-y-2">
            <div className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
              ▲ Top Đóng Góp Tích Cực
            </div>
            {contributors.length === 0 ? (
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 text-xs text-slate-400">
                Chưa có mã đóng góp dương trong kỳ.
              </div>
            ) : (
              <div className="space-y-2 text-xs tabular-nums">
                {contributors.map(item => (
                  <button
                    key={item.symbol}
                    type="button"
                    onClick={() => onSelectSymbolModal && onSelectSymbolModal(item.symbol)}
                    className="w-full text-left p-2.5 rounded-xl bg-slate-50/80 dark:bg-slate-800/50 hover:bg-emerald-50/60 dark:hover:bg-emerald-950/30 border border-slate-100 dark:border-slate-800 flex items-center justify-between transition-colors cursor-pointer"
                  >
                    <div className="min-w-0 pr-2">
                      <span className="font-bold text-slate-900 dark:text-slate-100">{item.symbol}</span>
                      <span className="text-slate-400 dark:text-slate-500 truncate block text-[11px]">{item.sector}</span>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="font-bold text-emerald-600 dark:text-emerald-400">+{item.contributionPct}%</span>
                      <span className="text-[11px] text-slate-400 block">{fmtShortVnd(item.totalPL)}</span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Top Kéo lùi */}
          <div className="space-y-2">
            <div className="text-xs font-semibold text-rose-600 dark:text-rose-400">
              ▼ Top Kéo Lùi Hiệu Suất
            </div>
            {detractors.length === 0 ? (
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 text-xs text-slate-400">
                Không có mã kéo lùi hiệu suất trong kỳ.
              </div>
            ) : (
              <div className="space-y-2 text-xs tabular-nums">
                {detractors.map(item => (
                  <button
                    key={item.symbol}
                    type="button"
                    onClick={() => onSelectSymbolModal && onSelectSymbolModal(item.symbol)}
                    className="w-full text-left p-2.5 rounded-xl bg-slate-50/80 dark:bg-slate-800/50 hover:bg-rose-50/60 dark:hover:bg-rose-950/30 border border-slate-100 dark:border-slate-800 flex items-center justify-between transition-colors cursor-pointer"
                  >
                    <div className="min-w-0 pr-2">
                      <span className="font-bold text-slate-900 dark:text-slate-100">{item.symbol}</span>
                      <span className="text-slate-400 dark:text-slate-500 truncate block text-[11px]">{item.sector}</span>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="font-bold text-rose-600 dark:text-rose-400">{item.contributionPct}%</span>
                      <span className="text-[11px] text-slate-400 block">{fmtShortVnd(item.totalPL)}</span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Đóng góp theo nhóm ngành */}
        {sectorAttribution.length > 0 && (
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2 text-xs">
            <div className="font-semibold text-slate-800 dark:text-slate-200">
              Đóng góp theo nhóm ngành chính
            </div>
            <div className="space-y-1.5 tabular-nums">
              {sectorAttribution.map(sec => {
                const isPos = sec.contributionPct >= 0;
                const widthPct = Math.max(6, Math.min(100, (Math.abs(sec.contributionPct) / maxSectorAbs) * 100));
                return (
                  <div key={sec.sector} className="flex items-center gap-2.5">
                    <span className="w-28 truncate text-slate-500 dark:text-slate-400" title={sec.sector}>
                      {sec.sector}
                    </span>
                    <div className="flex-1 h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${isPos ? 'bg-emerald-500' : 'bg-rose-500'}`}
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                    <span className={`w-14 text-right font-semibold ${plColor(sec.contributionPct)}`}>
                      {isPos ? '+' : ''}{sec.contributionPct}%
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* 6B. Cấu Trúc & Đặc Tính Định Giá Danh Mục (6 cột) */}
      <div className="lg:col-span-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 sm:p-6 flex flex-col justify-between gap-4">
        <div className="space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
                Cấu Trúc &amp; Đặc Tính Định Giá Danh Mục
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Phân bổ tài sản và mặt bằng định giá hiện tại đối chiếu với VN-Index.
              </p>
            </div>
            <span className="text-xs px-2.5 py-1 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-semibold text-slate-700 dark:text-slate-200 tabular-nums shrink-0">
              CP {snapshot.stockPct ?? 0}% · Tiền {snapshot.cashPct ?? 0}%
            </span>
          </div>

          {topHoldings.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400">
              Hiện chưa có vị thế cổ phiếu nào đang nắm giữ.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-right border-collapse tabular-nums">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <th className="py-2 text-left font-semibold">Top 5 Vị Thế</th>
                    <th className="py-2 font-semibold">Tỷ trọng</th>
                    <th className="py-2 font-semibold">Lãi/Lỗ</th>
                    <th className="py-2 font-semibold">P/E</th>
                    <th className="py-2 font-semibold">ROE</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {topHoldings.map(h => (
                    <tr
                      key={h.symbol}
                      onClick={() => onSelectSymbolModal && onSelectSymbolModal(h.symbol)}
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors cursor-pointer"
                    >
                      <td className="py-2.5 text-left font-bold text-slate-900 dark:text-slate-100">
                        {h.symbol}{' '}
                        <span className="font-normal text-slate-400 dark:text-slate-500 text-[11px]">
                          · {h.sector}
                        </span>
                      </td>
                      <td className="py-2.5 font-semibold text-slate-700 dark:text-slate-200">{h.weightPct}%</td>
                      <td className={`py-2.5 font-semibold ${plColor(h.plPct)}`}>
                        {h.plPct > 0 ? '+' : ''}{h.plPct}%
                      </td>
                      <td className="py-2.5 text-slate-600 dark:text-slate-300">{h.pe != null ? `${h.pe}x` : '—'}</td>
                      <td className="py-2.5 text-slate-600 dark:text-slate-300">{h.roe != null ? `${h.roe}%` : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* So sánh định giá danh mục vs VN-Index */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs text-center tabular-nums">
          <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">P/E Danh mục</div>
            <div className="font-bold text-sm text-slate-900 dark:text-slate-100 mt-0.5">
              {valuation.portPE != null ? `${valuation.portPE}x` : '—'}
            </div>
            <div className="text-[11px] text-slate-400">VNI: {valuation.benchPE}x</div>
          </div>
          <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">P/B Danh mục</div>
            <div className="font-bold text-sm text-slate-900 dark:text-slate-100 mt-0.5">
              {valuation.portPB != null ? `${valuation.portPB}x` : '—'}
            </div>
            <div className="text-[11px] text-slate-400">VNI: {valuation.benchPB}x</div>
          </div>
          <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">ROE Gia quyền</div>
            <div className="font-bold text-sm text-emerald-600 dark:text-emerald-400 mt-0.5">
              {valuation.portROE != null ? `${valuation.portROE}%` : '—'}
            </div>
            <div className="text-[11px] text-slate-400">VNI: {valuation.benchROE}%</div>
          </div>
          <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Tập trung Top 5</div>
            <div className="font-bold text-sm text-slate-900 dark:text-slate-100 mt-0.5">
              {snapshot.top5Concentration ?? 0}%
            </div>
            <div className="text-[11px] text-slate-400">{snapshot.holdingsCount ?? 0} mã đang giữ</div>
          </div>
        </div>
      </div>
    </section>
  );
}
