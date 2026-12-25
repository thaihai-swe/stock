import {
  ArrowDownLeft,
  ArrowUpRight,
  Award,
  Scale,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { Metric } from '../../shared/ui/index.js';
import { fmtMoney } from '../../utils/format.js';

export default function HistoryHeroHeader({
  filteredOrders = [],
  allOrdersCount = 0,
  isFiltered = false,
  filterLabel = '',
}) {
  const buys = filteredOrders.filter(t => t.type === 'BUY');
  const sells = filteredOrders.filter(t => t.type === 'SELL');

  const totalBuyCapital = buys.reduce((s, o) => s + (o.totalCost || (o.quantity * o.price)), 0);
  const totalSellRevenue = sells.reduce((s, o) => s + (o.netRevenue ?? o.totalRevenue ?? (o.quantity * o.price)), 0);
  const totalRealizedPL = sells.reduce((s, o) => s + (o.profitLoss || 0), 0);
  const totalCostOfSoldShares = sells.reduce((s, o) => s + (o.totalCost || 0), 0);
  const realizedRoiPct = totalCostOfSoldShares > 0
    ? parseFloat(((totalRealizedPL / totalCostOfSoldShares) * 100).toFixed(2))
    : 0;

  const wins = sells.filter(s => (s.profitLoss || 0) > 0);
  const losses = sells.filter(s => (s.profitLoss || 0) < 0);
  const winCount = wins.length;
  const lossCount = losses.length;
  const winRate = sells.length > 0 ? ((winCount / sells.length) * 100).toFixed(1) : '0.0';

  const totalWinAmount = wins.reduce((s, o) => s + o.profitLoss, 0);
  const totalLossAmount = Math.abs(losses.reduce((s, o) => s + o.profitLoss, 0));
  const avgWin = winCount > 0 ? Math.round(totalWinAmount / winCount) : 0;
  const avgLoss = lossCount > 0 ? Math.round(totalLossAmount / lossCount) : 0;
  const profitFactor = totalLossAmount > 0
    ? (totalWinAmount / totalLossAmount).toFixed(2)
    : (totalWinAmount > 0 ? '∞' : '0.00');

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
      <Metric
        label={isFiltered ? `Lãi/Lỗ Đã Chốt (${filterLabel || `${filteredOrders.length}/${allOrdersCount}`})` : 'Lãi / Lỗ Đã Chốt'}
        value={`${totalRealizedPL >= 0 ? '+' : ''}${fmtMoney(totalRealizedPL)}đ`}
        delta={`${realizedRoiPct >= 0 ? '+' : ''}${realizedRoiPct}% ROI`}
        deltaTone={totalRealizedPL >= 0 ? 'positive' : 'negative'}
        subtext={`${sells.length} lệnh bán · ${buys.length} lệnh mua`}
        icon={totalRealizedPL >= 0 ? TrendingUp : TrendingDown}
      />

      <Metric
        label="Vốn Giải Ngân (Mua)"
        value={`${fmtMoney(totalBuyCapital)}đ`}
        subtext={`${buys.length} lệnh mua khớp`}
        icon={ArrowDownLeft}
      />

      <Metric
        label="Tiền Thu Về (Bán)"
        value={`${fmtMoney(totalSellRevenue)}đ`}
        subtext={`${sells.length} lệnh bán khớp`}
        icon={ArrowUpRight}
      />

      <Metric
        label="Win Rate & Profit Factor"
        value={`${winRate}%`}
        delta={`PF ${profitFactor}`}
        deltaTone={Number(winRate) >= 50 ? 'positive' : 'warning'}
        subtext={`${winCount}W / ${lossCount}L · TB +${fmtMoney(avgWin)} / -${fmtMoney(avgLoss)}`}
        icon={sells.length > 0 ? Award : Scale}
      />
    </div>
  );
}
