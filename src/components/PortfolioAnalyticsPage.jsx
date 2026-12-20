import { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react';
import { fetchFundamentals, fetchPrices } from '../utils/api.js';
import { computeTotalHoldingCost } from '../utils/stockAnalytics.js';
import DashboardAnalyticsHub from './dashboard/DashboardAnalyticsHub.jsx';
import { TIMEFRAME_IDS } from '../utils/constants.js';

const StockDetailModal = lazy(() => import('./StockDetailModal.jsx'));

/**
 * Trang Hiệu Quả & Phân Tích Danh Mục Độc Lập (Tab cấp 1: /analytics)
 */
export default function PortfolioAnalyticsPage({
  data,
  refreshKey,
  onSuccess,
  onNavigateBuy,
  onNavigateSell,
  onSwitchTab,
}) {
  const { buyOrders = [], sellOrders = [], portfolio = [], dividends = [], watchlist = [] } = data || {};
  const cashBalance = data?.settings?.cashBalance ?? data?.cashBalance ?? 0;

  const [pricesData, setPricesData] = useState({ session: null, prices: {} });
  const [fundamentalsMap, setFundamentalsMap] = useState({});
  const [selectedSymbolModal, setSelectedSymbolModal] = useState(null);

  const loadMarketData = useCallback(async (force = false) => {
    if (!portfolio || portfolio.length === 0) return;
    const symbols = portfolio.map(p => p.symbol);
    try {
      const [priceRes, fundMap] = await Promise.all([
        fetchPrices(symbols, force).catch(() => null),
        fetchFundamentals(symbols, force).catch(() => null),
      ]);
      if (priceRes) setPricesData(priceRes);
      if (fundMap) setFundamentalsMap(fundMap);
    } catch (err) {
      console.warn('Lỗi tải dữ liệu phân tích danh mục:', err);
    }
  }, [portfolio]);

  useEffect(() => {
    loadMarketData(false);
  }, [loadMarketData]);

  useEffect(() => {
    if (refreshKey) {
      loadMarketData(true);
    }
  }, [refreshKey, loadMarketData]);

  const totalCumulativePL = useMemo(() => {
    const holdingCost = computeTotalHoldingCost(buyOrders, sellOrders);
    const totalMarketValue = portfolio.reduce((sum, p) => {
      const curP = pricesData?.prices?.[p.symbol]?.price || p.avgCost || 0;
      return sum + (p.totalQty * curP);
    }, 0);
    const unrealizedPL = totalMarketValue - holdingCost;
    const realizedPL = sellOrders.reduce((s, o) => s + (o.profitLoss || 0), 0);
    const cashDivs = (dividends || []).filter(d => d.type === 'CASH').reduce((s, d) => s + (d.netAmount || 0), 0);
    return realizedPL + unrealizedPL + cashDivs;
  }, [buyOrders, sellOrders, portfolio, dividends, pricesData]);

  return (
    <div className="space-y-5">
      <DashboardAnalyticsHub
        portfolio={portfolio}
        watchlist={watchlist}
        buyOrders={buyOrders}
        sellOrders={sellOrders}
        dividends={dividends}
        marketPrices={pricesData?.prices || {}}
        fundamentalsMap={fundamentalsMap}
        cashBalance={cashBalance}
        totalCumulativePL={totalCumulativePL}
        timeWindow={TIMEFRAME_IDS.ALL}
        periodLabel="Toàn Thời Gian"
        onSelectSymbolModal={setSelectedSymbolModal}
        onNavigateBuy={onNavigateBuy}
        onNavigateSell={onNavigateSell}
        onSwitchTab={onSwitchTab}
        onRefreshSuccess={onSuccess}
      />

      {selectedSymbolModal && (
        <Suspense fallback={null}>
          <StockDetailModal
            symbol={selectedSymbolModal}
            isOpen={!!selectedSymbolModal}
            onClose={() => setSelectedSymbolModal(null)}
            data={data}
            marketPrices={pricesData?.prices || {}}
            onNavigateBuy={onNavigateBuy}
            onNavigateSell={onNavigateSell}
            onSwitchTab={onSwitchTab}
          />
        </Suspense>
      )}
    </div>
  );
}
