import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Calendar,
  Download,
  Eye,
  EyeOff,
  FileCode2,
  FileText,
  PieChart,
  Printer,
  Sparkles,
  TrendingDown,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Badge, Card, EmptyState, Metric, WeightBar } from '../../shared/ui/index.js';
import {
  buildPeriodicReport,
  exportReportToMarkdown,
  getAvailableReportYears,
} from '../../utils/periodicReportEngine.js';
import { fmtDate, fmtMoney } from '../../utils/format.js';
import { useChartTheme } from '../../utils/useChartTheme.js';

const MONTHS = Array.from({ length: 12 }, (_, i) => i + 1);
const QUARTERS = [1, 2, 3, 4];

export default function PeriodicReportView({
  buyOrders = [],
  sellOrders = [],
  dividends = [],
  corporateActions = [],
  portfolio = [],
  marketPrices = {},
  fundamentalsMap = {},
  cashBalance = 0,
  privacyMode = false,
}) {
  const now = new Date();
  const chartTheme = useChartTheme();
  const [periodType, setPeriodType] = useState('month'); // 'month' | 'quarter' | 'year'
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [quarter, setQuarter] = useState(Math.ceil((now.getMonth() + 1) / 3));
  const [hideAmounts, setHideAmounts] = useState(privacyMode);
  const [userNote, setUserNote] = useState('');

  useEffect(() => {
    setHideAmounts(privacyMode);
  }, [privacyMode]);

  const availableYears = useMemo(
    () => getAvailableReportYears({ buyOrders, sellOrders, dividends, corporateActions }),
    [buyOrders, sellOrders, dividends, corporateActions]
  );

  const report = useMemo(
    () =>
      buildPeriodicReport({
        buyOrders,
        sellOrders,
        dividends,
        corporateActions,
        portfolio,
        marketPrices,
        fundamentalsMap,
        cashBalance,
        periodType,
        year,
        month,
        quarter,
      }),
    [buyOrders, sellOrders, dividends, corporateActions, portfolio, marketPrices, fundamentalsMap, cashBalance, periodType, year, month, quarter]
  );

  const noteStorageKey = `stock_report_note_${report.period.periodKey}`;
  useEffect(() => {
    try {
      setUserNote(localStorage.getItem(noteStorageKey) || '');
    } catch {
      setUserNote('');
    }
  }, [noteStorageKey]);

  const handleNoteChange = (val) => {
    setUserNote(val);
    try {
      localStorage.setItem(noteStorageKey, val);
    } catch {}
  };

  const maskMoney = (v, prefix = '') => (hideAmounts ? '••••••đ' : `${prefix}${fmtMoney(Math.round(v || 0))}đ`);

  const downloadFile = (content, filename, mime) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportMarkdown = () => {
    const md = exportReportToMarkdown(report, { hideAmounts, userNote });
    downloadFile(md, `bao_cao_dau_tu_${report.period.periodKey}.md`, 'text/markdown;charset=utf-8');
  };

  const handleExportJson = () => {
    const payload = { ...report, userNote, hideAmounts };
    downloadFile(JSON.stringify(payload, null, 2), `bao_cao_dau_tu_${report.period.periodKey}.json`, 'application/json');
  };

  const { period, activity, performance, snapshot, symbolBreakdown, timeline, highlights } = report;
  const chartRows = symbolBreakdown.filter(r => r.totalContribution !== 0).slice(0, 8);

  return (
    <div className="space-y-5">
      {/* 1. THANH ĐIỀU KHIỂN KỲ BÁO CÁO & XUẤT FILE (Ẩn khi in PDF) */}
      <div className="no-print bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700 text-xs font-bold">
            {[
              { id: 'month', label: 'Tháng' },
              { id: 'quarter', label: 'Quý' },
              { id: 'year', label: 'Năm' },
            ].map(tab => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setPeriodType(tab.id)}
                className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                  periodType === tab.id
                    ? 'bg-indigo-600 text-white shadow-2xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {periodType === 'month' && (
            <select
              value={month}
              onChange={e => setMonth(Number(e.target.value))}
              className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold cursor-pointer"
            >
              {MONTHS.map(m => (
                <option key={m} value={m}>Tháng {m}</option>
              ))}
            </select>
          )}

          {periodType === 'quarter' && (
            <select
              value={quarter}
              onChange={e => setQuarter(Number(e.target.value))}
              className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold cursor-pointer"
            >
              {QUARTERS.map(q => (
                <option key={q} value={q}>Quý {q}</option>
              ))}
            </select>
          )}

          <select
            value={year}
            onChange={e => setYear(Number(e.target.value))}
            className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold cursor-pointer"
          >
            {availableYears.map(y => (
              <option key={y} value={y}>Năm {y}</option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setHideAmounts(p => !p)}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
              hideAmounts
                ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-100'
            }`}
            title="Ẩn số tiền tuyệt đối, chỉ hiện % khi chụp/in chia sẻ"
          >
            {hideAmounts ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            <span>{hideAmounts ? 'Đang ẩn VND' : 'Ẩn số tiền'}</span>
          </button>

          <button
            type="button"
            onClick={handleExportMarkdown}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Tải .MD</span>
          </button>

          <button
            type="button"
            onClick={handleExportJson}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 transition-colors cursor-pointer"
          >
            <FileCode2 className="w-3.5 h-3.5" />
            <span>JSON</span>
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white shadow-2xs transition-colors cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>In / Xuất PDF</span>
          </button>
        </div>
      </div>

      {/* 2. TỜ BÁO CÁO TỔNG KẾT (PRINTABLE INVESTOR TEAR-SHEET) */}
      <div className="print-sheet space-y-5">
        {/* Banner đầu báo cáo */}
        <div className="rounded-2xl bg-gradient-to-r from-indigo-600 via-indigo-700 to-slate-900 p-5 sm:p-6 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-indigo-200">
              <FileText className="w-3.5 h-3.5" />
              <span>Báo Cáo Tổng Kết Danh Mục Đầu Tư</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-black tracking-tight">
              Tổng Kết {period.label}
            </h2>
            <p className="text-xs text-indigo-100/90 flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5" />
              <span>Kỳ: {fmtDate(period.startDate)} → {fmtDate(period.endDate)} · Xuất ngày {now.toLocaleDateString('vi-VN')}</span>
            </p>
          </div>
          <div className="flex items-center gap-2 self-start sm:self-center">
            <span className="px-3 py-1 rounded-full bg-white/15 border border-white/20 text-xs font-bold">
              {snapshot.holdingsCount} mã nắm giữ
            </span>
            {hideAmounts && (
              <span className="px-3 py-1 rounded-full bg-amber-400/20 border border-amber-300/30 text-amber-100 text-xs font-bold">
                Chế độ chia sẻ (%)
              </span>
            )}
          </div>
        </div>

        {/* 4 KPI Cốt Lõi Của Kỳ */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
          <Metric
            label="Thu Nhập Thực Hiện Trong Kỳ"
            value={maskMoney(performance.totalRealizedIncome, performance.totalRealizedIncome >= 0 ? '+' : '')}
            delta={performance.realizedCostBasis > 0 ? `ROI ${performance.realizedRoiPct >= 0 ? '+' : ''}${performance.realizedRoiPct.toFixed(1)}%` : null}
            deltaTone={performance.totalRealizedIncome >= 0 ? 'positive' : 'negative'}
            subtext={`Chốt lệnh: ${maskMoney(performance.realizedPL, performance.realizedPL >= 0 ? '+' : '')} · Cổ tức: ${maskMoney(activity.cashDividends, '+')}`}
            icon={performance.totalRealizedIncome >= 0 ? TrendingUp : TrendingDown}
          />
          <Metric
            label="Hoạt Động Giao Dịch"
            value={`${activity.buyCount + activity.sellCount} lệnh`}
            subtext={`Mua: ${activity.buyCount} (${maskMoney(activity.buyTotal)}) · Bán: ${activity.sellCount} (${maskMoney(activity.sellTotal)})`}
            icon={ArrowLeftRight}
          />
          <Metric
            label="Hiệu Suất Chốt Lệnh"
            value={performance.winRatePct != null ? `${performance.winRatePct.toFixed(1)}%` : '—'}
            delta={performance.payoffRatio != null ? `Payoff ${performance.payoffRatio.toFixed(2)}x` : null}
            deltaTone={performance.winRatePct != null ? (performance.winRatePct >= 50 ? 'positive' : 'warning') : 'neutral'}
            subtext={activity.sellCount > 0 ? `${performance.winCount} thắng / ${performance.lossCount} thua · Phí+Thuế: ${maskMoney(activity.totalFeesAndTaxes)}` : 'Chưa phát sinh lệnh bán trong kỳ'}
            icon={Sparkles}
          />
          <Metric
            label="NAV Hiện Tại & Lãi Tạm Tính"
            value={maskMoney(snapshot.currentNav)}
            delta={`${snapshot.totalUnrealizedPct >= 0 ? '+' : ''}${snapshot.totalUnrealizedPct.toFixed(1)}%`}
            deltaTone={snapshot.totalUnrealizedPL >= 0 ? 'positive' : 'negative'}
            subtext={`Vốn CP: ${maskMoney(snapshot.totalStockCost)} · Tiền mặt: ${snapshot.cashPctOfNav.toFixed(1)}% NAV`}
            icon={Wallet}
          />
        </div>

        {/* Biểu đồ đóng góp theo mã & Điểm nhấn + Ghi chú */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <Card
            className="lg:col-span-7"
            title="Đóng Góp Thực Hiện Theo Mã Trong Kỳ"
            subtitle="Bao gồm lãi/lỗ đã chốt và cổ tức tiền mặt nhận được"
            icon={PieChart}
          >
            {chartRows.length === 0 ? (
              <EmptyState
                icon={PieChart}
                title={`Chưa có lãi/lỗ chốt hoặc cổ tức trong ${period.label}`}
                description="Chọn kỳ khác (Quý / Năm) để xem đóng góp của từng mã."
              />
            ) : (
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartRows} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={chartTheme.grid} vertical={false} />
                    <XAxis dataKey="symbol" tick={{ fontSize: 11, fill: chartTheme.text }} />
                    <YAxis
                      tick={{ fontSize: 10, fill: chartTheme.text }}
                      tickFormatter={v => (hideAmounts ? '•••' : `${(v / 1e6).toFixed(1)}tr`)}
                    />
                    <Tooltip
                      formatter={(val) => [maskMoney(val, val >= 0 ? '+' : ''), 'Đóng góp thực hiện']}
                      contentStyle={{
                        backgroundColor: chartTheme.tooltipBg,
                        borderColor: chartTheme.tooltipBorder,
                        borderRadius: '12px',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="totalContribution" radius={[6, 6, 0, 0]}>
                      {chartRows.map(entry => (
                        <Cell key={entry.symbol} fill={entry.totalContribution >= 0 ? '#10b981' : '#f43f5e'} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </Card>

          <Card className="lg:col-span-5" title="Điểm Nhấn & Nhật Ký Tổng Kết" icon={Sparkles}>
            <div className="space-y-3">
              <ul className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
                {highlights.map((item, idx) => (
                  <li key={idx} className="flex items-start gap-2 leading-relaxed">
                    <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 mt-1.5 shrink-0" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>

              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1.5">
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Bài học &amp; Kế hoạch kỳ tới (Tự động lưu)
                </label>
                <textarea
                  rows={3}
                  value={userNote}
                  onChange={e => handleNoteChange(e.target.value)}
                  placeholder={`Ghi lại nhận xét cá nhân cho ${period.label}...`}
                  className="w-full rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-2.5 text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
            </div>
          </Card>
        </div>

        {/* Cơ cấu tỷ trọng vốn gốc hiện tại & Nhật ký giao dịch trong kỳ */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <Card
            className="lg:col-span-5"
            title="Cơ Cấu Tỷ Trọng Vốn Cổ Phiếu"
            subtitle="Tính theo tổng vốn gốc đã bỏ ra mua cổ phiếu (100%)"
            bodyClassName="p-0"
          >
            {snapshot.holdings.length === 0 ? (
              <EmptyState icon={Wallet} title="Chưa có vị thế nắm giữ" />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-500 dark:text-slate-400 uppercase text-[10px] border-b border-slate-100 dark:border-slate-800">
                    <tr>
                      <th className="text-left px-4 py-2.5">Mã / Ngành</th>
                      <th className="text-right px-3 py-2.5">Tỷ trọng vốn</th>
                      <th className="text-right px-4 py-2.5">Tạm tính</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {snapshot.holdings.map(h => (
                      <tr key={h.symbol}>
                        <td className="px-4 py-2.5">
                          <div className="font-extrabold text-slate-900 dark:text-slate-100">{h.symbol}</div>
                          <div className="text-[10px] text-slate-400">{h.sectorName}</div>
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          <WeightBar weightPct={h.weightPct} />
                        </td>
                        <td className={`px-4 py-2.5 text-right font-bold ${h.unrealizedPct >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'}`}>
                          {h.unrealizedPct >= 0 ? '+' : ''}{h.unrealizedPct.toFixed(1)}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <Card
            className="lg:col-span-7"
            title={`Nhật Ký Phát Sinh Trong ${period.label}`}
            badge={<Badge tone="neutral">{timeline.length} mục</Badge>}
            bodyClassName="p-0"
          >
            {timeline.length === 0 ? (
              <EmptyState
                icon={Calendar}
                title={`Không có giao dịch trong ${period.label}`}
                description="Thử chuyển sang kỳ Quý hoặc Năm để xem tổng hợp dài hơn."
              />
            ) : (
              <div className="overflow-x-auto max-h-80 overflow-y-auto">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-500 dark:text-slate-400 uppercase text-[10px] border-b border-slate-100 dark:border-slate-800 sticky top-0">
                    <tr>
                      <th className="text-left px-4 py-2.5">Ngày</th>
                      <th className="text-left px-3 py-2.5">Loại</th>
                      <th className="text-left px-3 py-2.5">Mã</th>
                      <th className="text-right px-3 py-2.5">Giá trị</th>
                      <th className="text-right px-4 py-2.5">Lãi / Lỗ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {timeline.map(item => (
                      <tr key={item.id}>
                        <td className="px-4 py-2.5 text-slate-500 whitespace-nowrap">{fmtDate(item.date)}</td>
                        <td className="px-3 py-2.5">
                          <Badge tone={item.type === 'BUY' ? 'info' : item.type === 'SELL' ? 'warning' : 'positive'}>
                            {item.type === 'BUY' ? 'Mua' : item.type === 'SELL' ? 'Bán' : 'Cổ tức'}
                          </Badge>
                        </td>
                        <td className="px-3 py-2.5 font-extrabold text-slate-900 dark:text-slate-100">
                          {item.symbol}
                          {item.qty > 0 && (
                            <span className="ml-1 text-[10px] font-normal text-slate-400">
                              ({item.qty.toLocaleString()})
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-right font-semibold text-slate-700 dark:text-slate-200">
                          {maskMoney(Math.abs(item.amount))}
                        </td>
                        <td className={`px-4 py-2.5 text-right font-bold ${
                          item.pl == null
                            ? 'text-slate-400'
                            : item.pl >= 0
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-rose-500'
                        }`}>
                          {item.pl == null ? '—' : maskMoney(item.pl, item.pl >= 0 ? '+' : '')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
