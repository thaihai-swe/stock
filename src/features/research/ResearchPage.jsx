import { Suspense, lazy, useEffect, useState } from 'react';
import { Eye, Filter, Search } from 'lucide-react';
import { Tabs } from '../../shared/ui/index.js';
import { TabSkeleton } from '../../components/common/SkeletonLoader.jsx';
import StockProfilePage from './StockProfilePage.jsx';

const ConfluenceAndDeepValueCard = lazy(() => import('../../components/dashboard/ConfluenceAndDeepValueCard.jsx'));
const Watchlist = lazy(() => import('../../components/Watchlist.jsx'));

export default function ResearchPage({
  data,
  initialSubTab = 'profile', // 'profile' | 'screener' | 'watchlist'
  initialSymbol = '',
  onSuccess,
  onOpenTrade,
}) {
  const [subTab, setSubTab] = useState(initialSubTab);
  const [symbol, setSymbol] = useState(initialSymbol);

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  useEffect(() => {
    if (initialSymbol) {
      setSymbol(initialSymbol.toUpperCase());
      setSubTab('profile');
    }
  }, [initialSymbol]);

  const { portfolio = [], watchlist = [] } = data || {};

  const handleOpenStock = (sym) => {
    if (sym) setSymbol(String(sym).toUpperCase());
    setSubTab('profile');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900 dark:text-white tracking-tight">Nghiên Cứu</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Hồ sơ định giá tinh gọn, bộ lọc cơ hội (Hội tụ 4G · Tiền mặt ròng · Bán tháo quá đà) và danh sách theo dõi
          </p>
        </div>
        <Tabs
          activeId={subTab}
          onChange={setSubTab}
          items={[
            { id: 'profile', label: 'Hồ Sơ Mã', icon: Search },
            { id: 'screener', label: 'Bộ Lọc Cơ Hội', icon: Filter },
            { id: 'watchlist', label: 'Theo Dõi', icon: Eye, count: watchlist.length },
          ]}
        />
      </div>

      <Suspense fallback={<TabSkeleton />}>
        {subTab === 'profile' && (
          <StockProfilePage
            initialSymbol={symbol}
            portfolio={portfolio}
            watchlist={watchlist}
            onOpenBuy={(sym) => onOpenTrade('buy', sym)}
          />
        )}

        {subTab === 'screener' && (
          <ConfluenceAndDeepValueCard
            portfolio={portfolio}
            watchlist={watchlist}
            onNavigateBuy={(sym) => onOpenTrade('buy', sym)}
            onSwitchTab={(tab, sym) => {
              if (tab === 'valuation' && sym) handleOpenStock(sym);
            }}
          />
        )}

        {subTab === 'watchlist' && (
          <Watchlist
            watchlist={watchlist}
            portfolio={portfolio}
            onSuccess={onSuccess}
            onSelectBuy={(s) => onOpenTrade('buy', typeof s === 'string' ? s : s?.symbol)}
            onSelectSell={(s) => onOpenTrade('sell', typeof s === 'string' ? s : s?.symbol)}
          />
        )}
      </Suspense>
    </div>
  );
}
