import { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Award,
  BarChart2,
  BookOpen,
  Info,
  LayoutGrid,
  Repeat,
  RotateCcw,
  Search,
  Table2,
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
  const [showAllChart, setShowAllChart] = useState(false);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'holding' | 'closed' | 'profit' | 'loss'
  const [sortBy, setSortBy] = useState('cumulativePL');
  const [sortDir, setSortDir] = useState('desc'); // 'desc' | 'asc'
  const [mobileView, setMobileView] = useState('card'); // 'card' | 'table'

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
      overallWinRate: perf.overallWinRate || 0,
      best: perf.topProfitStock?.cumulativePL > 0 ? perf.topProfitStock : null,
      worst: perf.topLossStock?.cumulativePL < 0 ? perf.topLossStock : null,
    };
  }, [stockList, perf.topProfitStock, perf.topLossStock, perf.overallWinRate]);

  const handleSort = (field) => {
    if (sortBy === field) {
      setSortDir(d => (d === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortBy(field);
      setSortDir(field === 'symbol' ? 'asc' : 'desc');
    }
  };

  const renderSortIcon = (field) => {
    if (sortBy !== field) return <ArrowUpDown className="w-3 h-3 text-slate-300 dark:text-slate-600 shrink-0" />;
    return sortDir === 'asc'
      ? <ArrowUp className="w-3 h-3 text-indigo-600 dark:text-indigo-400 shrink-0" />
      : <ArrowDown className="w-3 h-3 text-indigo-600 dark:text-indigo-400 shrink-0" />;
  };

  const filteredRows = useMemo(() => {
    const mult = sortDir === 'asc' ? 1 : -1;
    return stockList
      .filter(s => {
        if (query.trim() && !s.symbol.includes(query.trim().toUpperCase())) return false;
        if (statusFilter === 'holding' && !s.isHolding) return false;
        if (statusFilter === 'closed' && s.isHolding) return false;
        if (statusFilter === 'profit' && s.cumulativePL < 0) return false;
        if (statusFilter === 'loss' && s.cumulativePL >= 0) return false;
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'symbol') return a.symbol.localeCompare(b.symbol) * mult;
        if (sortBy === 'status') return ((a.isHolding ? 1 : 0) - (b.isHolding ? 1 : 0)) * mult;
        return ((a[sortBy] || 0) - (b[sortBy] || 0)) * mult;
      });
  }, [stockList, query, statusFilter, sortBy, sortDir]);

  const filteredTotals = useMemo(() => {
    const capitalBasis = filteredRows.reduce((s, x) => s + (x.capitalBasis || 0), 0);
    const totalBuyVolume = filteredRows.reduce((s, x) => s + (x.totalBuyVolume || 0), 0);
    const realizedPL = filteredRows.reduce((s, x) => s + (x.realizedPL || 0), 0);
    const unrealizedPL = filteredRows.reduce((s, x) => s + (x.isHolding ? (x.unrealizedPL || 0) : 0), 0);
    const cashDividends = filteredRows.reduce((s, x) => s + (x.cashDividends || 0), 0);
    const cumulativePL = filteredRows.reduce((s, x) => s + (x.cumulativePL || 0), 0);
    const totalSells = filteredRows.reduce((s, x) => s + (x.sellCount || 0), 0);
    const totalWins = filteredRows.reduce((s, x) => s + (x.winCount || 0), 0);
    const totalLosses = filteredRows.reduce((s, x) => s + (x.lossCount || 0), 0);
    return {
      capitalBasis,
      turnover: capitalBasis > 0 ? totalBuyVolume / capitalBasis : 1,
      realizedPL,
      unrealizedPL,
      cashDividends,
      cumulativePL,
      roiPct: capitalBasis > 0 ? (cumulativePL / capitalBasis) * 100 : 0,
      totalSells,
      totalWins,
      totalLosses,
      winRate: totalSells > 0 ? (totalWins / totalSells) * 100 : 0,
    };
  }, [filteredRows]);

  const chartData = useMemo(() => {
    const mapped = filteredRows
      .map(s => ({
        symbol: s.symbol,
        value: chartUnit === 'amount' ? Math.round(s.cumulativePL) : s.roiPct,
        cumulativePL: s.cumulativePL,
        roiPct: s.roiPct,
        capitalTurnover: s.capitalTurnover,
        capitalBasis: s.capitalBasis,
        isHolding: s.isHolding,
      }))
      .sort((a, b) => b.value - a.value);
    return showAllChart ? mapped : mapped.slice(0, 12);
  }, [filteredRows, chartUnit, showAllChart]);

  const hasActiveFilter = Boolean(query.trim()) || statusFilter !== 'all';

  return (
    <div className="space-y-5">
      {/* 1. Thanh Điều Khiển Chu Kỳ & 3 Chế Độ Tính Vốn (V2 Style) */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <TimeFilterBar
            preset={tf.preset}
            startDate={tf.startDate}
            endDate={tf.endDate}
            onSelectPreset={tf.selectPreset}
            onChangeDates={tf.updateCustomDates}
            onReset={tf.reset}
          />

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
          subtext={`${summary.totalCount} mã (${summary.holdingCount} giữ · ${summary.closedCount} tất toán) · Win ${summary.overallWinRate}%`}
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
          <div className="flex items-center gap-2 flex-wrap">
            {filteredRows.length > 12 && (
              <button
                type="button"
                onClick={() => setShowAllChart(p => !p)}
                className="px-2.5 py-1 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                {showAllChart ? 'Thu gọn Top 12' : `Xem tất cả (${filteredRows.length})`}
              </button>
            )}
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
        subtitle="Bấm tiêu đề cột để sắp xếp 2 chiều · Rê chuột vào cột Vốn/ROI để xem đủ 3 chế độ vốn (Peak Net · Peak Cost · Gross Buy)"
        badge={<Badge tone="info">{filteredRows.length} / {stockList.length} mã</Badge>}
        bodyClassName="p-0"
      >
        {/* Thanh Bộ Lọc Riêng (Không làm tràn tiêu đề Card) */}
        <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/60 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 flex-wrap">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                value={query}
                onChange={e => setQuery(e.target.value)}
                placeholder="Tìm mã CP..."
                className="pl-8 pr-2.5 py-1.5 text-xs rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 w-32 sm:w-36 uppercase font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
            <select
              value={statusFilter}
              onChange={e => setStatusFilter(e.target.value)}
              className="text-xs font-semibold px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 cursor-pointer"
            >
              <option value="all">Tất cả ({summary.totalCount})</option>
              <option value="holding">Đang giữ ({summary.holdingCount})</option>
              <option value="closed">Đã tất toán ({summary.closedCount})</option>
              <option value="profit">Có lãi</option>
              <option value="loss">Đang lỗ</option>
            </select>
            <select
              value={sortBy}
              onChange={e => {
                setSortBy(e.target.value);
                setSortDir(e.target.value === 'symbol' ? 'asc' : 'desc');
              }}
              className="text-xs font-semibold px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 cursor-pointer"
            >
              <option value="cumulativePL">Xếp theo Tổng Lãi/Lỗ</option>
              <option value="roiPct">Xếp theo ROI %</option>
              <option value="capitalTurnover">Xếp theo Xoay vốn</option>
              <option value="realizedPL">Xếp theo Lãi đã chốt</option>
              <option value="unrealizedPL">Xếp theo Lãi tạm tính</option>
              <option value="cashDividends">Xếp theo Cổ tức</option>
              <option value="capitalBasis">Xếp theo Vốn sử dụng</option>
              <option value="winRate">Xếp theo Win Rate</option>
              <option value="symbol">Xếp theo Mã CP (A-Z)</option>
            </select>
            <button
              type="button"
              onClick={() => setSortDir(d => (d === 'desc' ? 'asc' : 'desc'))}
              title={sortDir === 'desc' ? 'Đang xếp giảm dần' : 'Đang xếp tăng dần'}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-semibold bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
            >
              {sortDir === 'desc' ? <ArrowDown className="w-3.5 h-3.5" /> : <ArrowUp className="w-3.5 h-3.5" />}
              <span>{sortDir === 'desc' ? 'Cao → Thấp' : 'Thấp → Cao'}</span>
            </button>
            {hasActiveFilter && (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setStatusFilter('all');
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-semibold text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-950/70 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Xóa lọc</span>
              </button>
            )}
          </div>

          {/* Mobile Card / Table Toggle */}
          <div className="inline-flex sm:hidden p-0.5 rounded-xl bg-slate-200/70 dark:bg-slate-800 text-[11px] font-bold">
            <button
              type="button"
              onClick={() => setMobileView('card')}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg cursor-pointer ${
                mobileView === 'card' ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-300' : 'text-slate-500'
              }`}
            >
              <LayoutGrid className="w-3 h-3" /> Thẻ
            </button>
            <button
              type="button"
              onClick={() => setMobileView('table')}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg cursor-pointer ${
                mobileView === 'table' ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-300' : 'text-slate-500'
              }`}
            >
              <Table2 className="w-3 h-3" /> Bảng
            </button>
          </div>
        </div>

        {filteredRows.length === 0 ? (
          <div className="p-6">
            <EmptyState icon={BarChart2} title="Không có mã phù hợp với bộ lọc" />
          </div>
        ) : (
          <>
            {/* CHẾ ĐỘ THẺ CHO MOBILE */}
            {mobileView === 'card' && (
              <div className="sm:hidden divide-y divide-slate-100 dark:divide-slate-800">
                {filteredRows.map(s => (
                  <div key={s.symbol} className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onSelectSymbolModal && onSelectSymbolModal(s.symbol)}
                            className="font-extrabold text-base text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                          >
                            {s.symbol}
                          </button>
                          <Badge tone={s.isHolding ? 'positive' : 'neutral'}>
                            {s.isHolding ? `Giữ ${s.holdingQty.toLocaleString()}` : 'Đã tất toán'}
                          </Badge>
                        </div>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          {s.buyCount} mua · {s.sellCount} bán{s.divCount > 0 ? ` · ${s.divCount} CT` : ''}
                        </p>
                      </div>
                      <div className="text-right">
                        <div className={`text-sm font-extrabold ${s.cumulativePL >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'}`}>
                          {maskMoney(s.cumulativePL, s.cumulativePL >= 0 ? '+' : '')}
                        </div>
                        <div className="mt-0.5">
                          <Badge tone={s.roiPct >= 0 ? 'positive' : 'negative'}>
                            ROI {s.roiPct >= 0 ? '+' : ''}{s.roiPct.toFixed(1)}%
                          </Badge>
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5 text-xs bg-slate-50 dark:bg-slate-800/50 rounded-xl p-3">
                      <div>
                        <span className="text-[10px] uppercase text-slate-400 block">{activeCapitalMeta.label}</span>
                        <span className="font-bold text-slate-800 dark:text-slate-100">{maskMoney(s.capitalBasis)}</span>
                        {s.capitalTurnover > 1.05 && (
                          <span className="block text-[10px] text-indigo-600 dark:text-indigo-400 font-semibold">
                            Xoay {s.capitalTurnover}x · {capitalMode === CAPITAL_MODES.GROSS_BUY ? `Thực ${maskMoney(s.peakNetCapital)}` : `Mua ${maskMoney(s.totalBuyVolume)}`}
                          </span>
                        )}
                      </div>
                      <div>
                        <span className="text-[10px] uppercase text-slate-400 block">Đã chốt</span>
                        <span className={`font-bold ${s.realizedPL > 0 ? 'text-emerald-600 dark:text-emerald-400' : s.realizedPL < 0 ? 'text-rose-500' : 'text-slate-400'}`}>
                          {s.sellCount > 0 ? maskMoney(s.realizedPL, s.realizedPL >= 0 ? '+' : '') : '—'}
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] uppercase text-slate-400 block">Tạm tính</span>
                        <span className={`font-bold ${s.unrealizedPL > 0 ? 'text-emerald-600 dark:text-emerald-400' : s.unrealizedPL < 0 ? 'text-rose-500' : 'text-slate-400'}`}>
                          {s.isHolding ? maskMoney(s.unrealizedPL, s.unrealizedPL >= 0 ? '+' : '') : '—'}
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] uppercase text-slate-400 block">Cổ tức / Win Rate</span>
                        <span className="font-bold text-amber-600 dark:text-amber-400">
                          {s.cashDividends > 0 ? maskMoney(s.cashDividends, '+') : '—'}
                        </span>
                        <span className="text-slate-400 mx-1">·</span>
                        <span className="font-bold text-indigo-600 dark:text-indigo-400">
                          {s.sellCount > 0 ? `${s.winRate}%` : '—'}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => onSelectSymbolModal && onSelectSymbolModal(s.symbol)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 font-semibold cursor-pointer"
                      >
                        <BookOpen className="w-3 h-3" /> Sổ cái
                      </button>
                      {onOpenResearch && (
                        <button
                          type="button"
                          onClick={() => onOpenResearch(s.symbol)}
                          className="px-2.5 py-1 rounded-lg text-xs bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold cursor-pointer"
                        >
                          Định giá
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* CHẾ ĐỘ BẢNG ĐẦY ĐỦ (DESKTOP & TABLE MODE) */}
            <div className={`overflow-x-auto ${mobileView === 'card' ? 'hidden sm:block' : 'block'}`}>
              <table className="w-full text-xs border-collapse">
                <thead className="bg-slate-50 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400 uppercase text-[10px] font-bold border-b border-slate-200/80 dark:border-slate-800 select-none">
                  <tr>
                    <th
                      onClick={() => handleSort('symbol')}
                      className="text-left px-3.5 py-3 cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800 sticky left-0 z-10 bg-slate-50 dark:bg-slate-800/95 shadow-[2px_0_6px_-2px_rgba(0,0,0,0.08)] whitespace-nowrap"
                    >
                      <span className="inline-flex items-center gap-1">Mã CP / Trạng thái {renderSortIcon('symbol')}</span>
                    </th>
                    <th
                      onClick={() => handleSort('capitalBasis')}
                      title={activeCapitalMeta.desc}
                      className="text-right px-2.5 py-3 cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
                    >
                      <span className="inline-flex items-center justify-end gap-1">{activeCapitalMeta.label} {renderSortIcon('capitalBasis')}</span>
                    </th>
                    <th
                      onClick={() => handleSort('realizedPL')}
                      className="text-right px-2.5 py-3 cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
                    >
                      <span className="inline-flex items-center justify-end gap-1">Đã chốt {renderSortIcon('realizedPL')}</span>
                    </th>
                    <th
                      onClick={() => handleSort('unrealizedPL')}
                      className="text-right px-2.5 py-3 cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
                    >
                      <span className="inline-flex items-center justify-end gap-1">Tạm tính {renderSortIcon('unrealizedPL')}</span>
                    </th>
                    <th
                      onClick={() => handleSort('cashDividends')}
                      className="text-right px-2.5 py-3 cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
                    >
                      <span className="inline-flex items-center justify-end gap-1">Cổ tức {renderSortIcon('cashDividends')}</span>
                    </th>
                    <th
                      onClick={() => handleSort('cumulativePL')}
                      className="text-right px-3 py-3 cursor-pointer hover:bg-indigo-100/60 dark:hover:bg-indigo-950/60 bg-indigo-50/50 dark:bg-indigo-950/30 text-indigo-800 dark:text-indigo-300 whitespace-nowrap"
                    >
                      <span className="inline-flex items-center justify-end gap-1">Tổng Lãi / Lỗ {renderSortIcon('cumulativePL')}</span>
                    </th>
                    <th
                      onClick={() => handleSort('roiPct')}
                      className="text-right px-2.5 py-3 cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
                    >
                      <span className="inline-flex items-center justify-end gap-1">ROI % {renderSortIcon('roiPct')}</span>
                    </th>
                    <th
                      onClick={() => handleSort('winRate')}
                      className="text-right px-2.5 py-3 cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
                    >
                      <span className="inline-flex items-center justify-end gap-1">Win Rate {renderSortIcon('winRate')}</span>
                    </th>
                    <th className="text-right px-3.5 py-3 whitespace-nowrap">Chi tiết</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredRows.map(s => {
                    const capitalTooltip = [
                      `Peak Net (Vốn thực tối đa): ${fmtMoney(s.peakNetCapital)}đ (ROI ${s.roiByPeakNet >= 0 ? '+' : ''}${s.roiByPeakNet}%)`,
                      `Peak Cost (Vốn đỉnh vị thế): ${fmtMoney(s.peakActiveCost)}đ (ROI ${s.roiByPeakActive >= 0 ? '+' : ''}${s.roiByPeakActive}%)`,
                      `Tổng mua (Gross Buy): ${fmtMoney(s.totalBuyVolume)}đ (ROI ${s.roiByGrossBuy >= 0 ? '+' : ''}${s.roiByGrossBuy}%)`,
                      s.capitalTurnover > 1.05 ? `Xoay vốn: ${s.capitalTurnover}x (${s.roundTrips || 0} vòng tất toán)` : '',
                      s.firstTradeDate ? `Giai đoạn: ${s.firstTradeDate} → ${s.lastTradeDate}` : '',
                    ]
                      .filter(Boolean)
                      .join('\n');

                    return (
                      <tr key={s.symbol} className="group hover:bg-slate-50/90 dark:hover:bg-slate-800/40 transition-colors">
                        {/* 1. Mã CP / Trạng thái (Sticky Left) */}
                        <td className="px-3.5 py-3 sticky left-0 z-10 bg-white dark:bg-slate-900 group-hover:bg-slate-50 dark:group-hover:bg-slate-800/90 shadow-[2px_0_6px_-2px_rgba(0,0,0,0.06)] whitespace-nowrap">
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => onSelectSymbolModal && onSelectSymbolModal(s.symbol)}
                              className="font-extrabold text-sm text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                            >
                              {s.symbol}
                            </button>
                            <Badge tone={s.isHolding ? 'positive' : 'neutral'}>
                              {s.isHolding ? `Giữ ${s.holdingQty.toLocaleString()}` : 'Tất toán'}
                            </Badge>
                          </div>
                          <div className="text-[10px] text-slate-400 mt-0.5">
                            {s.buyCount}M · {s.sellCount}B{s.divCount > 0 ? ` · ${s.divCount}CT` : ''}
                            {s.isHolding && s.avgCost > 0 && (
                              <span className="text-slate-500 dark:text-slate-400">
                                {' '}· TB {privacyMode ? '•••' : fmtMoney(Math.round(s.avgCost))}
                                {s.livePrice ? ` → ${fmtMoney(Math.round(s.livePrice))}` : ''}
                              </span>
                            )}
                          </div>
                        </td>

                        {/* 2. Vốn sử dụng + Đối chiếu + Xoay vốn */}
                        <td className="px-2.5 py-3 text-right whitespace-nowrap" title={privacyMode ? undefined : capitalTooltip}>
                          <div className="font-bold text-slate-800 dark:text-slate-100 tabular-nums">
                            {maskMoney(s.capitalBasis)}
                          </div>
                          {s.capitalTurnover > 1.05 ? (
                            <div className="flex items-center justify-end gap-1 text-[10px] mt-0.5">
                              <span className="text-slate-400 dark:text-slate-500">
                                {capitalMode === CAPITAL_MODES.GROSS_BUY
                                  ? `Thực ${maskMoney(s.peakNetCapital)}`
                                  : `Mua ${maskMoney(s.totalBuyVolume)}`}
                              </span>
                              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-300 font-bold">
                                <Repeat className="w-2.5 h-2.5" />
                                {s.capitalTurnover}x{s.roundTrips > 0 ? ` (${s.roundTrips}v)` : ''}
                              </span>
                            </div>
                          ) : (
                            <div className="text-[10px] text-slate-400 mt-0.5">1.0x</div>
                          )}
                        </td>

                        {/* 3. Đã chốt */}
                        <td className={`px-2.5 py-3 text-right font-semibold tabular-nums whitespace-nowrap ${s.realizedPL > 0 ? 'text-emerald-600 dark:text-emerald-400' : s.realizedPL < 0 ? 'text-rose-500' : 'text-slate-400'}`}>
                          {s.sellCount > 0 ? maskMoney(s.realizedPL, s.realizedPL >= 0 ? '+' : '') : '—'}
                        </td>

                        {/* 4. Tạm tính */}
                        <td className="px-2.5 py-3 text-right tabular-nums whitespace-nowrap">
                          {s.isHolding ? (
                            <div>
                              <div className={`font-semibold ${s.unrealizedPL > 0 ? 'text-emerald-600 dark:text-emerald-400' : s.unrealizedPL < 0 ? 'text-rose-500' : 'text-slate-400'}`}>
                                {maskMoney(s.unrealizedPL, s.unrealizedPL >= 0 ? '+' : '')}
                              </div>
                              <div className={`text-[10px] font-medium ${s.unrealizedPLPct >= 0 ? 'text-emerald-500/80' : 'text-rose-400'}`}>
                                {s.unrealizedPLPct >= 0 ? '+' : ''}{s.unrealizedPLPct.toFixed(1)}%
                              </div>
                            </div>
                          ) : (
                            <span className="text-slate-300 dark:text-slate-600">—</span>
                          )}
                        </td>

                        {/* 5. Cổ tức */}
                        <td className={`px-2.5 py-3 text-right font-semibold tabular-nums whitespace-nowrap ${s.cashDividends > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-slate-400'}`}>
                          {s.cashDividends > 0 ? maskMoney(s.cashDividends, '+') : '—'}
                        </td>

                        {/* 6. Tổng Lãi / Lỗ (Highlighted) */}
                        <td className={`px-3 py-3 text-right font-extrabold tabular-nums whitespace-nowrap bg-indigo-50/30 dark:bg-indigo-950/20 ${s.cumulativePL >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'}`}>
                          {maskMoney(s.cumulativePL, s.cumulativePL >= 0 ? '+' : '')}
                        </td>

                        {/* 7. ROI % */}
                        <td className="px-2.5 py-3 text-right whitespace-nowrap" title={privacyMode ? undefined : capitalTooltip}>
                          <Badge tone={s.roiPct >= 0 ? 'positive' : 'negative'}>
                            {s.roiPct >= 0 ? '+' : ''}{s.roiPct.toFixed(1)}%
                          </Badge>
                        </td>

                        {/* 8. Win Rate */}
                        <td className="px-2.5 py-3 text-right tabular-nums whitespace-nowrap">
                          {s.sellCount > 0 ? (
                            <div>
                              <div className={`font-bold ${s.winRate >= 50 ? 'text-indigo-600 dark:text-indigo-400' : 'text-amber-600 dark:text-amber-400'}`}>
                                {s.winRate}%
                              </div>
                              <div className="text-[10px] text-slate-400">
                                {s.winCount}T / {s.lossCount}B
                              </div>
                            </div>
                          ) : (
                            <span className="text-slate-300 dark:text-slate-600">—</span>
                          )}
                        </td>

                        {/* 9. Thao tác */}
                        <td className="px-3.5 py-3 text-right whitespace-nowrap space-x-1">
                          <button
                            type="button"
                            onClick={() => onSelectSymbolModal && onSelectSymbolModal(s.symbol)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 dark:hover:bg-indigo-900 text-indigo-700 dark:text-indigo-300 font-semibold cursor-pointer"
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

                {/* Dòng TỔNG CỘNG (Sticky Footer Summary) */}
                <tfoot className="bg-slate-50/95 dark:bg-slate-800/80 border-t-2 border-slate-200 dark:border-slate-700 text-xs font-bold">
                  <tr>
                    <td className="px-3.5 py-3 sticky left-0 z-10 bg-slate-50 dark:bg-slate-800 shadow-[2px_0_6px_-2px_rgba(0,0,0,0.06)] whitespace-nowrap text-slate-800 dark:text-slate-100">
                      TỔNG CỘNG ({filteredRows.length} mã)
                    </td>
                    <td className="px-2.5 py-3 text-right tabular-nums whitespace-nowrap text-slate-800 dark:text-slate-100">
                      <div>{maskMoney(filteredTotals.capitalBasis)}</div>
                      <div className="text-[10px] text-indigo-600 dark:text-indigo-400 font-semibold">
                        TB Xoay {filteredTotals.turnover.toFixed(2)}x
                      </div>
                    </td>
                    <td className={`px-2.5 py-3 text-right tabular-nums whitespace-nowrap ${filteredTotals.realizedPL >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'}`}>
                      {maskMoney(filteredTotals.realizedPL, filteredTotals.realizedPL >= 0 ? '+' : '')}
                    </td>
                    <td className={`px-2.5 py-3 text-right tabular-nums whitespace-nowrap ${filteredTotals.unrealizedPL >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'}`}>
                      {maskMoney(filteredTotals.unrealizedPL, filteredTotals.unrealizedPL >= 0 ? '+' : '')}
                    </td>
                    <td className="px-2.5 py-3 text-right tabular-nums whitespace-nowrap text-amber-600 dark:text-amber-400">
                      {filteredTotals.cashDividends > 0 ? maskMoney(filteredTotals.cashDividends, '+') : '—'}
                    </td>
                    <td className={`px-3 py-3 text-right font-extrabold tabular-nums whitespace-nowrap bg-indigo-50/50 dark:bg-indigo-950/30 ${filteredTotals.cumulativePL >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'}`}>
                      {maskMoney(filteredTotals.cumulativePL, filteredTotals.cumulativePL >= 0 ? '+' : '')}
                    </td>
                    <td className="px-2.5 py-3 text-right whitespace-nowrap">
                      <Badge tone={filteredTotals.roiPct >= 0 ? 'positive' : 'negative'}>
                        {filteredTotals.roiPct >= 0 ? '+' : ''}{filteredTotals.roiPct.toFixed(1)}%
                      </Badge>
                    </td>
                    <td className="px-2.5 py-3 text-right tabular-nums whitespace-nowrap text-indigo-600 dark:text-indigo-400">
                      {filteredTotals.totalSells > 0 ? (
                        <div>
                          <div>{filteredTotals.winRate.toFixed(1)}%</div>
                          <div className="text-[10px] text-slate-400 font-medium">
                            {filteredTotals.totalWins}T / {filteredTotals.totalLosses}B
                          </div>
                        </div>
                      ) : '—'}
                    </td>
                    <td className="px-3.5 py-3" />
                  </tr>
                </tfoot>
              </table>
            </div>

            {/* Footer thanh trạng thái bảng */}
            <div className="px-4 py-2.5 bg-slate-50/70 dark:bg-slate-900/80 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
              <span>
                Hiển thị <b className="text-slate-700 dark:text-slate-200">{filteredRows.length}</b> / {stockList.length} mã cổ phiếu · Chuẩn vốn: <b className="text-indigo-600 dark:text-indigo-400">{activeCapitalMeta.label}</b>
              </span>
              <span>
                Tổng P&amp;L Tích Luỹ:{' '}
                <b className={filteredTotals.cumulativePL >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'}>
                  {maskMoney(filteredTotals.cumulativePL, filteredTotals.cumulativePL >= 0 ? '+' : '')}
                </b>
              </span>
            </div>
          </>
        )}
      </Card>
    </div>
  );
}
