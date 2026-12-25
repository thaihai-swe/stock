import { useMemo, useState } from 'react';
import {
  Award,
  BarChart2,
  BookOpen,
  Info,
  Repeat,
  Search,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Badge, Card, EmptyState, Metric, TimeFilterBar, useTimeRangeFilter } from '../../shared/ui/index.js';
import { computeStockPerformance, CAPITAL_MODES } from '../../utils/stockAnalytics.js';
import { fmtMoney } from '../../utils/format.js';
import { useChartTheme } from '../../utils/useChartTheme.js';

const CAPITAL_MODE_OPTIONS = [
  {
    id: CAPITAL_MODES.PEAK_NET,
    label: 'Vốn thực tối đa',
    desc: 'Số tiền ròng tối đa từ túi từng bỏ vào mã (đã trừ tiền bán thu về & cổ tức). Phản ánh đúng hiệu suất khi đảo hàng / tái đầu tư lãi kép.',
  },
  {
    id: CAPITAL_MODES.PEAK_ACTIVE,
    label: 'Vốn đỉnh vị thế',
    desc: 'Giá vốn FIFO lớn nhất từng nắm giữ tại cùng một thời điểm.',
  },
  {
    id: CAPITAL_MODES.GROSS_BUY,
    label: 'Tổng mua',
    desc: 'Cộng dồn toàn bộ giá trị các lệnh mua (Gross Buy Turnover), không trừ vốn xoay vòng.',
  },
];

export default function PerStockPerformanceView({
  buyOrders = [],
  sellOrders = [],
  dividends = [],
  marketPrices = {},
  privacyMode = false,
  onSelectSymbolModal,
  onOpenResearch,
}) {
  const chartTheme = useChartTheme();
  const tf = useTimeRangeFilter();
  const [capitalMode, setCapitalMode] = useState(CAPITAL_MODES.PEAK_NET);
  const [chartUnit, setChartUnit] = useState('amount'); // 'amount' | 'roi'
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'holding' | 'closed' | 'profit' | 'loss'
  const [sortBy, setSortBy] = useState('cumulativePL');

  const maskMoney = (v, prefix = '') => (privacyMode ? '••••••đ' : `${prefix}${fmtMoney(Math.round(v || 0))}đ`);
  const activeCapitalMeta = CAPITAL_MODE_OPTIONS.find(m => m.id === capitalMode) || CAPITAL_MODE_OPTIONS[0];

  const perf = useMemo(
    () =>
      computeStockPerformance(buyOrders, sellOrders, dividends, marketPrices, {
        startDate: tf.startDate,
        endDate: tf.endDate,
        capitalMode,
      }),
    [buyOrders, sellOrders, dividends, marketPrices, tf.startDate, tf.endDate, capitalMode]
  );

  const stockList = perf.stockList || [];
  const summary = useMemo(() => {
    const totalPL = stockList.reduce((s, x) => s + (x.cumulativePL || 0), 0);
    const totalCapital = stockList.reduce((s, x) => s + (x.capitalBasis || 0), 0);
    const totalBuyVol = stockList.reduce((s, x) => s + (x.totalBuyVolume || 0), 0);
    const avgTurnover = totalCapital > 0 ? totalBuyVol / totalCapital : 1;
    const totalRoi = totalCapital > 0 ? (totalPL / totalCapital) * 100 : 0;
    const holdingCount = stockList.filter(x => x.isHolding).length;
    return {
      totalCount: stockList.length,
      holdingCount,
      closedCount: stockList.length - holdingCount,
      totalPL,
      totalCapital,
      avgTurnover,
      totalRoi,
      best: perf.topProfitStock?.cumulativePL > 0 ? perf.topProfitStock : null,
      worst: perf.topLossStock?.cumulativePL < 0 ? perf.topLossStock : null,
    };
  }, [stockList, perf.topProfitStock, perf.topLossStock]);

  const filteredRows = useMemo(() => {
    return stockList
      .filter(s => {
        if (query.trim() && !s.symbol.includes(query.trim().toUpperCase())) return false;
        if (statusFilter === 'holding' && !s.isHolding) return false;
        if (statusFilter === 'closed' && s.isHolding) return false;
        if (statusFilter === 'profit' && s.cumulativePL < 0) return false;
        if (statusFilter === 'loss' && s.cumulativePL >= 0) return false;
        return true;
      })
      .sort((a, b) => (b[sortBy] || 0) - (a[sortBy] || 0));
  }, [stockList, query, statusFilter, sortBy]);

  const chartData = useMemo(
    () =>
      filteredRows
        .map(s => ({
          symbol: s.symbol,
          value: chartUnit === 'amount' ? Math.round(s.cumulativePL) : s.roiPct,
          cumulativePL: s.cumulativePL,
          roiPct: s.roiPct,
          capitalTurnover: s.capitalTurnover,
          capitalBasis: s.capitalBasis,
          isHolding: s.isHolding,
        }))
        .sort((a, b) => b.value - a.value)
        .slice(0, 12),
    [filteredRows, chartUnit]
  );

  return (
    <div className="space-y-5">
      {/* 1. Thanh Điều Khiển Chu Kỳ & 3 Chế Độ Tính Vốn (V2 Style) */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Chu kỳ thời gian (hỗ trợ Tuỳ chọn ngày) */}
          <TimeFilterBar
            preset={tf.preset}
            startDate={tf.startDate}
            endDate={tf.endDate}
            onSelectPreset={tf.selectPreset}
            onChangeDates={tf.updateCustomDates}
            onReset={tf.reset}
          />

          {/* 3 Chế độ tính vốn (chuẩn V1) */}
          <div className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700 text-xs font-bold self-start lg:self-auto">
            {CAPITAL_MODE_OPTIONS.map(opt => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setCapitalMode(opt.id)}
                className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                  capitalMode === opt.id
                    ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-300 shadow-2xs'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
          <Info className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
          <span><b className="text-slate-700 dark:text-slate-200">{activeCapitalMeta.label}:</b> {activeCapitalMeta.desc}</span>
        </p>
      </div>

      {/* 2. 4 KPI Cốt Lõi (Lãi/Lỗ, Xoay Vốn, Top Thắng, Top Lỗ) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
        <Metric
          label="Tổng Lãi / Lỗ Tích Lũy"
          value={maskMoney(summary.totalPL, summary.totalPL >= 0 ? '+' : '')}
          delta={`${summary.totalRoi >= 0 ? '+' : ''}${summary.totalRoi.toFixed(1)}% ROI`}
          deltaTone={summary.totalPL >= 0 ? 'positive' : 'negative'}
          subtext={`Trên ${summary.totalCount} mã (${summary.holdingCount} giữ · ${summary.closedCount} tất toán)`}
          icon={summary.totalPL >= 0 ? TrendingUp : TrendingDown}
        />
        <Metric
          label="Hiệu Quả Xoay Vòng Vốn"
          value={`${summary.avgTurnover.toFixed(2)}x`}
          delta={summary.avgTurnover > 1.05 ? 'Đảo vốn tích cực' : 'Nắm giữ ổn định'}
          deltaTone={summary.avgTurnover > 1.05 ? 'info' : 'neutral'}
          subtext={`${activeCapitalMeta.label}: ${maskMoney(summary.totalCapital)}`}
          icon={Repeat}
        />
        <Metric
          label="Mã Sinh Lời Tốt Nhất"
          value={summary.best ? summary.best.symbol : '—'}
          delta={summary.best ? `${summary.best.roiPct >= 0 ? '+' : ''}${summary.best.roiPct}%` : null}
          deltaTone="positive"
          subtext={summary.best ? maskMoney(summary.best.cumulativePL, '+') : 'Chưa có mã có lãi'}
          icon={Award}
        />
        <Metric
          label="Mã Kéo Giảm Nhiều Nhất"
          value={summary.worst ? summary.worst.symbol : '—'}
          delta={summary.worst ? `${summary.worst.roiPct}%` : null}
          deltaTone="negative"
          subtext={summary.worst ? maskMoney(summary.worst.cumulativePL) : 'Không có mã đang âm'}
          icon={TrendingDown}
        />
      </div>

      {/* 3. Biểu Đồ Đóng Góp Theo Mã (VNĐ / ROI %) */}
      <Card
        title="Biểu Đồ Đóng Góp Hiệu Suất Từng Mã"
        subtitle="Bấm trực tiếp vào cột cổ phiếu để mở Sổ cái Lãi/Lỗ FIFO"
        icon={BarChart2}
        action={
          <div className="inline-flex p-0.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold">
            <button
              type="button"
              onClick={() => setChartUnit('amount')}
              className={`px-2.5 py-1 rounded-lg cursor-pointer transition-all ${
                chartUnit === 'amount'
                  ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-300 shadow-2xs'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              VNĐ
            </button>
            <button
              type="button"
              onClick={() => setChartUnit('roi')}
              className={`px-2.5 py-1 rounded-lg cursor-pointer transition-all ${
                chartUnit === 'roi'
                  ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-300 shadow-2xs'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              ROI %
            </button>
          </div>
        }
      >
        {chartData.length === 0 ? (
          <EmptyState icon={BarChart2} title="Chưa có dữ liệu giao dịch trong kỳ" />
        ) : (
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={chartTheme.grid} vertical={false} />
                <XAxis dataKey="symbol" tick={{ fontSize: 11, fontWeight: 700, fill: chartTheme.text }} />
                <YAxis
                  tick={{ fontSize: 10, fill: chartTheme.text }}
                  tickFormatter={v =>
                    chartUnit === 'roi' ? `${v}%` : privacyMode ? '•••' : `${(v / 1e6).toFixed(1)}tr`
                  }
                />
                <ReferenceLine y={0} stroke={chartTheme.grid} />
                <Tooltip
                  formatter={(val, _name, ctx) => {
                    const row = ctx?.payload;
                    const label =
                      chartUnit === 'roi'
                        ? `${val >= 0 ? '+' : ''}${val}%`
                        : maskMoney(val, val >= 0 ? '+' : '');
                    const extra = row?.capitalTurnover > 1.05 ? ` · Xoay ${row.capitalTurnover}x` : '';
                    return [`${label}${extra}`, chartUnit === 'roi' ? 'ROI' : 'Tổng Lãi/Lỗ'];
                  }}
                  contentStyle={{
                    backgroundColor: chartTheme.tooltipBg,
                    borderColor: chartTheme.tooltipBorder,
                    borderRadius: '12px',
                    fontSize: '12px',
                  }}
                />
                <Bar
                  dataKey="value"
                  radius={[6, 6, 0, 0]}
                  className="cursor-pointer"
                  onClick={(entry) => entry?.symbol && onSelectSymbolModal && onSelectSymbolModal(entry.symbol)}
                >
                  {chartData.map(entry => (
                    <Cell key={entry.symbol} fill={entry.value >= 0 ? '#10b981' : '#f43f5e'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </Card>

      {/* 4. Bảng Chi Tiết Hiệu Quả & Xoay Vòng Vốn Từng Mã */}
      <Card
        title="Bảng Hiệu Quả Đầu Tư & Xoay Vốn Từng Cổ Phiếu"
        subtitle="Rê chuột vào cột Vốn để đối chiếu cả 3 chế độ vốn (Peak Net · Peak Cost · Gross Buy)"
        action={
          <div className="flex items-center gap-2 flex-wrap">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                value={query}
                onChange={e => setQuery(e.target.value)}
                placeholder="Tìm mã..."
                className="pl-8 pr-2.5 py-1.5 text-xs rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 w-28 sm:w-32 uppercase font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
            <select
              value={statusFilter}
              onChange={e => setStatusFilter(e.target.value)}
              className="text-xs font-semibold px-2.5 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 cursor-pointer"
            >
              <option value="all">Tất cả ({summary.totalCount})</option>
              <option value="holding">Đang giữ ({summary.holdingCount})</option>
              <option value="closed">Đã tất toán ({summary.closedCount})</option>
              <option value="profit">Có lãi</option>
              <option value="loss">Đang lỗ</option>
            </select>
            <select
              value={sortBy}
              onChange={e => setSortBy(e.target.value)}
              className="text-xs font-semibold px-2.5 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 cursor-pointer"
            >
              <option value="cumulativePL">Xếp theo Tổng Lãi/Lỗ</option>
              <option value="roiPct">Xếp theo ROI %</option>
              <option value="capitalTurnover">Xếp theo Xoay vốn</option>
              <option value="realizedPL">Xếp theo Lãi đã chốt</option>
              <option value="cashDividends">Xếp theo Cổ tức</option>
              <option value="capitalBasis">Xếp theo Vốn sử dụng</option>
            </select>
          </div>
        }
        bodyClassName="p-0"
      >
        {filteredRows.length === 0 ? (
          <EmptyState icon={BarChart2} title="Không có mã phù hợp với bộ lọc" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-500 dark:text-slate-400 uppercase text-[10px] border-b border-slate-100 dark:border-slate-800">
                <tr>
                  <th className="text-left px-4 py-3">Mã CP / Trạng thái</th>
                  <th className="text-right px-3 py-3">{activeCapitalMeta.label} / Xoay vốn</th>
                  <th className="text-right px-3 py-3">Đã chốt</th>
                  <th className="text-right px-3 py-3">Tạm tính</th>
                  <th className="text-right px-3 py-3">Cổ tức</th>
                  <th className="text-right px-3 py-3">Tổng Lãi / Lỗ</th>
                  <th className="text-right px-3 py-3">ROI</th>
                  <th className="text-right px-4 py-3">Chi tiết</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredRows.map(s => {
                  const capitalTooltip = [
                    `Peak Net: ${fmtMoney(s.peakNetCapital)}đ (ROI ${s.roiByPeakNet >= 0 ? '+' : ''}${s.roiByPeakNet}%)`,
                    `Peak Cost: ${fmtMoney(s.peakActiveCost)}đ (ROI ${s.roiByPeakActive >= 0 ? '+' : ''}${s.roiByPeakActive}%)`,
                    `Tổng mua: ${fmtMoney(s.totalBuyVolume)}đ (ROI ${s.roiByGrossBuy >= 0 ? '+' : ''}${s.roiByGrossBuy}%)`,
                    s.capitalTurnover > 1.05 ? `Xoay vốn: ${s.capitalTurnover}x (${s.roundTrips || 0} vòng tất toán)` : '',
                  ]
                    .filter(Boolean)
                    .join('\n');

                  return (
                    <tr key={s.symbol} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onSelectSymbolModal && onSelectSymbolModal(s.symbol)}
                            className="font-extrabold text-sm text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                          >
                            {s.symbol}
                          </button>
                          <Badge tone={s.isHolding ? 'positive' : 'neutral'}>
                            {s.isHolding ? `Giữ ${s.holdingQty.toLocaleString()}` : 'Đã tất toán'}
                          </Badge>
                        </div>
                        <div className="text-[10px] text-slate-400 mt-0.5">
                          {s.buyCount} mua · {s.sellCount} bán{s.divCount > 0 ? ` · ${s.divCount} cổ tức` : ''}
                        </div>
                      </td>

                      <td className="px-3 py-3 text-right" title={privacyMode ? undefined : capitalTooltip}>
                        <div className="font-semibold text-slate-800 dark:text-slate-200">
                          {maskMoney(s.capitalBasis)}
                        </div>
                        {s.capitalTurnover > 1.05 && (
                          <div className="inline-flex items-center gap-1 text-[10px] font-bold text-indigo-600 dark:text-indigo-400 mt-0.5">
                            <Repeat className="w-2.5 h-2.5" />
                            <span>Xoay {s.capitalTurnover}x{s.roundTrips > 0 ? ` (${s.roundTrips} vòng)` : ''}</span>
                          </div>
                        )}
                      </td>

                      <td className={`px-3 py-3 text-right font-semibold ${s.realizedPL > 0 ? 'text-emerald-600 dark:text-emerald-400' : s.realizedPL < 0 ? 'text-rose-500' : 'text-slate-400'}`}>
                        {s.sellCount > 0 ? maskMoney(s.realizedPL, s.realizedPL >= 0 ? '+' : '') : '—'}
                      </td>

                      <td className={`px-3 py-3 text-right font-semibold ${s.unrealizedPL > 0 ? 'text-emerald-600 dark:text-emerald-400' : s.unrealizedPL < 0 ? 'text-rose-500' : 'text-slate-400'}`}>
                        {s.isHolding ? maskMoney(s.unrealizedPL, s.unrealizedPL >= 0 ? '+' : '') : '—'}
                      </td>

                      <td className={`px-3 py-3 text-right font-semibold ${s.cashDividends > 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400'}`}>
                        {s.cashDividends > 0 ? maskMoney(s.cashDividends, '+') : '—'}
                      </td>

                      <td className={`px-3 py-3 text-right font-extrabold ${s.cumulativePL >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'}`}>
                        {maskMoney(s.cumulativePL, s.cumulativePL >= 0 ? '+' : '')}
                      </td>

                      <td className="px-3 py-3 text-right">
                        <Badge tone={s.roiPct >= 0 ? 'positive' : 'negative'}>
                          {s.roiPct >= 0 ? '+' : ''}{s.roiPct.toFixed(1)}%
                        </Badge>
                      </td>

                      <td className="px-4 py-3 text-right whitespace-nowrap space-x-1.5">
                        <button
                          type="button"
                          onClick={() => onSelectSymbolModal && onSelectSymbolModal(s.symbol)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 dark:hover:bg-indigo-900 text-indigo-700 dark:text-indigo-300 font-semibold cursor-pointer"
                        >
                          <BookOpen className="w-3 h-3" />
                          <span>Sổ cái</span>
                        </button>
                        {onOpenResearch && (
                          <button
                            type="button"
                            onClick={() => onOpenResearch(s.symbol)}
                            className="px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-semibold cursor-pointer"
                          >
                            Định giá
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
