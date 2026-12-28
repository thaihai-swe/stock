import { Suspense, lazy, useEffect, useState } from 'react';
import {
  ArrowLeftRight,
  Gift,
  History,
  Layers,
} from 'lucide-react';
import { Tabs } from '../../shared/ui/index.js';
import { TabSkeleton } from '../../components/common/SkeletonLoader.jsx';

const BuyForm = lazy(() => import('../../components/BuyForm.jsx'));
const SellForm = lazy(() => import('../../components/SellForm.jsx'));
const TransactionHistory = lazy(() => import('../../components/TransactionHistory.jsx'));
const CorporateActionsManager = lazy(() => import('../../components/CorporateActionsManager.jsx'));
const ManualDividendsV2Panel = lazy(() => import('../../components/ManualDividendsV2Panel.jsx'));
const DcaPlannerView = lazy(() => import('../../components/DcaPlannerView.jsx'));

export default function LedgerPage({
  data,
  pricesMap = {},
  initialTab = 'order', // 'order' | 'history' | 'rights' | 'dca'
  initialOrderSide = 'buy', // 'buy' | 'sell'
  initialSymbol = '',
  onSuccess,
  onSwitchTab,
  onInspectStock,
}) {
  const [subTab, setSubTab] = useState(initialTab);
  const [rightsMode, setRightsMode] = useState('corporate_actions'); // 'corporate_actions' | 'manual_dividends'
  const [orderSide, setOrderSide] = useState(initialOrderSide);
  const [symbol, setSymbol] = useState(initialSymbol);

  useEffect(() => {
    setSubTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    setOrderSide(initialOrderSide);
  }, [initialOrderSide]);

  useEffect(() => {
    if (initialSymbol) setSymbol(initialSymbol);
  }, [initialSymbol]);

  const {
    buyOrders = [],
    sellOrders = [],
    dividends = [],
    portfolio = [],
    corporateActions = [],
    watchlist = [],
  } = data || {};

  const openOrder = (side, sym = '') => {
    setOrderSide(side);
    if (sym) setSymbol(sym);
    setSubTab('order');
  };

  return (
    <div className="space-y-5">
      {/* Header + 4 Clean Tabs (Max 2 levels) */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900 dark:text-white tracking-tight">Giao Dịch</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Ghi lệnh mua/bán, đối soát sổ cái FIFO, xử lý sự kiện quyền và lập kế hoạch DCA
          </p>
        </div>
        <Tabs
          activeId={subTab}
          onChange={setSubTab}
          items={[
            { id: 'order', label: 'Đặt Lệnh', icon: ArrowLeftRight },
            { id: 'history', label: 'Sổ Lệnh FIFO', icon: History, count: buyOrders.length + sellOrders.length },
            { id: 'rights', label: 'Quyền & Cổ Tức', icon: Gift, count: corporateActions.length + dividends.length },
            { id: 'dca', label: 'Kế Hoạch DCA', icon: Layers },
          ]}
        />
      </div>

      <Suspense fallback={<TabSkeleton />}>
        {/* TAB 1: ĐẶT LỆNH MUA / BÁN */}
        {subTab === 'order' && (
          <div className="space-y-4 max-w-4xl">
            <div className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700 text-xs font-bold">
              <button
                type="button"
                onClick={() => setOrderSide('buy')}
                className={`px-4 py-1.5 rounded-lg transition-all cursor-pointer ${
                  orderSide === 'buy'
                    ? 'bg-emerald-600 text-white shadow-2xs'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                Mua Vào
              </button>
              <button
                type="button"
                onClick={() => setOrderSide('sell')}
                className={`px-4 py-1.5 rounded-lg transition-all cursor-pointer ${
                  orderSide === 'sell'
                    ? 'bg-rose-600 text-white shadow-2xs'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                Bán Ra
              </button>
            </div>

            {orderSide === 'buy' ? (
              <BuyForm
                onSuccess={onSuccess}
                initialSymbol={symbol}
                portfolio={portfolio}
                watchlist={watchlist}
                marketPrices={pricesMap}
              />
            ) : (
              <SellForm
                onSuccess={onSuccess}
                portfolio={portfolio}
                initialSymbol={symbol}
                marketPrices={pricesMap}
              />
            )}
          </div>
        )}

        {/* TAB 2: SỔ LỆNH FIFO */}
        {subTab === 'history' && (
          <TransactionHistory
            data={data}
            onSuccess={onSuccess}
            onNavigateBuy={(s) => openOrder('buy', typeof s === 'string' ? s : s?.symbol)}
            onNavigateSell={(s) => openOrder('sell', typeof s === 'string' ? s : s?.symbol)}
            onSwitchTab={onSwitchTab}
            onInspectStock={onInspectStock}
          />
        )}

        {/* TAB 3: QUYỀN & CỔ TỨC (SỰ KIỆN QUYỀN TỰ ĐỘNG + SỔ CỔ TỨC THỦ CÔNG) */}
        {subTab === 'rights' && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:inline-flex p-1 rounded-xl bg-[#EFECE3] dark:bg-[#18241F] border border-[#E4DDD0] dark:border-[#23332C] text-xs font-bold w-full sm:w-auto">
              <button
                type="button"
                onClick={() => setRightsMode('corporate_actions')}
                className={`px-3 py-2 sm:py-1.5 rounded-lg transition-all cursor-pointer text-center ${
                  rightsMode === 'corporate_actions'
                    ? 'bg-[#0F3D2E] text-[#F8F6F1] dark:bg-emerald-700 dark:text-white shadow-2xs'
                    : 'text-[#526158] dark:text-[#8FA399]'
                }`}
              >
                Sự Kiện Quyền ({corporateActions.length})
              </button>
              <button
                type="button"
                onClick={() => setRightsMode('manual_dividends')}
                className={`px-3 py-2 sm:py-1.5 rounded-lg transition-all cursor-pointer text-center ${
                  rightsMode === 'manual_dividends'
                    ? 'bg-[#0F3D2E] text-[#F8F6F1] dark:bg-emerald-700 dark:text-white shadow-2xs'
                    : 'text-[#526158] dark:text-[#8FA399]'
                }`}
              >
                Cổ Tức Thủ Công ({dividends.length})
              </button>
            </div>

            {rightsMode === 'corporate_actions' ? (
              <CorporateActionsManager
                corporateActions={corporateActions}
                portfolio={portfolio}
                buyOrders={buyOrders}
                sellOrders={sellOrders}
                onSuccess={onSuccess}
              />
            ) : (
              <ManualDividendsV2Panel
                dividends={dividends}
                portfolio={portfolio}
                onSuccess={onSuccess}
              />
            )}
          </div>
        )}

        {/* TAB 4: KẾ HOẠCH DCA */}
        {subTab === 'dca' && (
          <DcaPlannerView
            portfolio={portfolio}
            initialStock={symbol ? { symbol } : null}
            onNavigateBuy={(s) => openOrder('buy', typeof s === 'string' ? s : s?.symbol)}
          />
        )}
      </Suspense>
    </div>
  );
}
