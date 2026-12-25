import { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { queryClient } from './shared/data/queryClient.js';
import {
  useFundamentalsQuery,
  useInvalidatePortfolioData,
  useMarketPricesQuery,
  useUserDataQuery,
} from './shared/data/useAppData.js';
import AppShell from './layout/AppShell.jsx';
import CommandPalette from './layout/CommandPalette.jsx';
import TodayPage from './features/today/TodayPage.jsx';
import { DashboardSkeleton, TabSkeleton } from './components/common/SkeletonLoader.jsx';
import { useTheme } from './context/ThemeContext.jsx';

const PortfolioPage = lazy(() => import('./features/portfolio/PortfolioPage.jsx'));
const LedgerPage = lazy(() => import('./features/ledger/LedgerPage.jsx'));
const ResearchPage = lazy(() => import('./features/research/ResearchPage.jsx'));
const MarketPage = lazy(() => import('./features/market/MarketPage.jsx'));
const Settings = lazy(() => import('./components/Settings.jsx'));
const StockDetailModal = lazy(() => import('./components/StockDetailModal.jsx'));

const prefetchScreen = (id) => {
  switch (id) {
    case 'portfolio': import('./features/portfolio/PortfolioPage.jsx'); break;
    case 'ledger': import('./features/ledger/LedgerPage.jsx'); break;
    case 'research': import('./features/research/ResearchPage.jsx'); break;
    case 'market': import('./features/market/MarketPage.jsx'); break;
    case 'settings': import('./components/Settings.jsx'); break;
    default: break;
  }
};

function MainAppInner({
  currentUser,
  onOpenLogin,
  onSwitchToDemo,
  onLogout,
  onCloneDemo,
  isCloning,
}) {
  const { isDark, toggleTheme } = useTheme();
  const [screen, setScreen] = useState('today'); // 'today' | 'portfolio' | 'ledger' | 'research' | 'market' | 'settings'
  const [portfolioSub, setPortfolioSub] = useState('positions');
  const [ledgerTab, setLedgerTab] = useState('order');
  const [orderSide, setOrderSide] = useState('buy');
  const [tradeSymbol, setTradeSymbol] = useState('');
  const [researchSub, setResearchSub] = useState('profile');
  const [researchSymbol, setResearchSymbol] = useState('');
  const [marketSub, setMarketSub] = useState('equities');
  const [detailSymbol, setDetailSymbol] = useState(null);
  const [isCmdOpen, setIsCmdOpen] = useState(false);
  const [privacyMode, setPrivacyMode] = useState(() => {
    try {
      return localStorage.getItem('stock_privacy_mode') === 'true';
    } catch {
      return false;
    }
  });

  const togglePrivacy = () => {
    setPrivacyMode(prev => {
      const next = !prev;
      try { localStorage.setItem('stock_privacy_mode', String(next)); } catch {}
      return next;
    });
  };

  useEffect(() => {
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsCmdOpen(prev => !prev);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const invalidateAll = useInvalidatePortfolioData();
  const { data, isLoading, isError, error, isFetching, refetch } = useUserDataQuery();

  const symbols = useMemo(() => {
    const portSyms = (data?.portfolio || []).map(p => p.symbol);
    const watchSyms = (data?.watchlist || []).map(w => w.symbol);
    return Array.from(new Set([...portSyms, ...watchSyms].filter(Boolean)));
  }, [data]);

  const { data: pricesRes } = useMarketPricesQuery(symbols);
  const { data: fundamentalsMap } = useFundamentalsQuery(symbols);

  const openResearch = (sym = '', sub = 'profile') => {
    if (sym) setResearchSymbol(String(sym).toUpperCase());
    setResearchSub(sub);
    setScreen('research');
  };

  const openTrade = (type = 'buy', sym = '') => {
    if (type === 'dividend' || type === 'rights') {
      setLedgerTab('rights');
    } else if (type === 'dca') {
      setLedgerTab('dca');
    } else if (type === 'history') {
      setLedgerTab('history');
    } else {
      setOrderSide(type === 'sell' ? 'sell' : 'buy');
      setLedgerTab('order');
    }
    setTradeSymbol(sym ? String(sym).toUpperCase() : '');
    setScreen('ledger');
  };

  const handleLegacySwitchTab = (targetTab, param) => {
    const sym = typeof param === 'string' ? param : param?.symbol || '';
    if (targetTab === 'valuation') {
      openResearch(sym, 'profile');
    } else if (['buy', 'sell', 'dividend', 'dca', 'history'].includes(targetTab)) {
      openTrade(targetTab, sym);
    } else if (targetTab === 'market' || targetTab === 'macro') {
      setScreen('market');
    } else if (targetTab === 'watchlist') {
      openResearch('', 'watchlist');
    } else if (targetTab === 'stocks') {
      setPortfolioSub('stocks');
      setScreen('portfolio');
    } else if (targetTab === 'analytics') {
      setPortfolioSub('performance');
      setScreen('portfolio');
    } else {
      setScreen('today');
    }
  };

  const handleNavigate = (nextScreen, nextSub = '') => {
    if (nextScreen === 'portfolio') {
      setPortfolioSub(nextSub || 'positions');
    } else if (nextScreen === 'ledger') {
      setLedgerTab(nextSub || 'order');
    } else if (nextScreen === 'research') {
      setResearchSub(nextSub || 'profile');
    } else if (nextScreen === 'market') {
      setMarketSub(nextSub || 'equities');
    }
    setScreen(nextScreen);
  };

  const activeSubTab =
    screen === 'portfolio' ? portfolioSub :
    screen === 'ledger' ? ledgerTab :
    screen === 'research' ? researchSub :
    screen === 'market' ? marketSub : '';

  return (
    <AppShell
      activeScreen={screen}
      activeSubTab={activeSubTab}
      onSelectScreen={(s) => handleNavigate(s)}
      onNavigate={handleNavigate}
      onPrefetchScreen={prefetchScreen}
      currentUser={currentUser}
      onOpenLogin={onOpenLogin}
      onSwitchToDemo={onSwitchToDemo}
      onLogout={onLogout}
      onCloneDemo={onCloneDemo}
      isCloning={isCloning}
      isDark={isDark}
      onToggleTheme={toggleTheme}
      privacyMode={privacyMode}
      onTogglePrivacy={togglePrivacy}
      onOpenCommandPalette={() => setIsCmdOpen(true)}
      isRefreshing={isFetching}
      onRefresh={() => refetch()}
    >
      {isLoading ? (
        <DashboardSkeleton />
      ) : isError || !data ? (
        <div className="max-w-md mx-auto my-12 p-6 rounded-2xl bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-900/50 text-center space-y-3 shadow-xs">
          <p className="text-sm font-bold text-rose-600 dark:text-rose-400">
            Không thể tải dữ liệu danh mục
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {error?.message || 'Kết nối tới máy chủ dữ liệu đang tạm gián đoạn.'}
          </p>
          <button
            type="button"
            onClick={() => refetch()}
            className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer"
          >
            Thử lại
          </button>
        </div>
      ) : (
        <Suspense fallback={<TabSkeleton />}>
          {screen === 'today' && (
            <TodayPage
              data={data}
              pricesMap={pricesRes?.prices || {}}
              fundamentalsMap={fundamentalsMap || {}}
              privacyMode={privacyMode}
              onOpenResearch={(sym) => openResearch(sym, 'profile')}
              onOpenTrade={openTrade}
              onOpenMarket={() => handleNavigate('market', 'equities')}
              onOpenPortfolio={() => handleNavigate('portfolio', 'performance')}
              onOpenStockPerformance={() => handleNavigate('portfolio', 'stocks')}
              onInspectStock={setDetailSymbol}
            />
          )}

          {screen === 'portfolio' && (
            <PortfolioPage
              data={data}
              pricesMap={pricesRes?.prices || {}}
              fundamentalsMap={fundamentalsMap || {}}
              privacyMode={privacyMode}
              initialSubTab={portfolioSub}
              onSubTabChange={setPortfolioSub}
              onOpenResearch={(sym) => openResearch(sym, 'profile')}
              onOpenTrade={openTrade}
              onInspectStock={setDetailSymbol}
            />
          )}

          {screen === 'ledger' && (
            <LedgerPage
              data={data}
              pricesMap={pricesRes?.prices || {}}
              initialTab={ledgerTab}
              initialOrderSide={orderSide}
              initialSymbol={tradeSymbol}
              onSuccess={invalidateAll}
              onSwitchTab={handleLegacySwitchTab}
              onInspectStock={setDetailSymbol}
            />
          )}

          {screen === 'research' && (
            <ResearchPage
              data={data}
              initialSubTab={researchSub}
              initialSymbol={researchSymbol}
              onSuccess={invalidateAll}
              onOpenTrade={openTrade}
            />
          )}

          {screen === 'market' && (
            <MarketPage
              initialSubTab={marketSub}
              onSubTabChange={setMarketSub}
            />
          )}

          {screen === 'settings' && (
            <Settings
              data={data}
              currentUser={currentUser}
              onSuccess={invalidateAll}
            />
          )}
        </Suspense>
      )}

      <CommandPalette
        isOpen={isCmdOpen}
        onClose={() => setIsCmdOpen(false)}
        symbols={symbols}
        onSelectScreen={(s) => handleNavigate(s)}
        onOpenResearch={(sym) => openResearch(sym, 'profile')}
        onOpenTrade={openTrade}
        onOpenStockPerformance={() => handleNavigate('portfolio', 'stocks')}
        onOpenReport={() => handleNavigate('portfolio', 'report')}
        onToggleTheme={toggleTheme}
        onTogglePrivacy={togglePrivacy}
      />

      {detailSymbol && (
        <Suspense fallback={null}>
          <StockDetailModal
            symbol={detailSymbol}
            isOpen={Boolean(detailSymbol)}
            onClose={() => setDetailSymbol(null)}
            data={data}
            marketPrices={pricesRes?.prices || {}}
            onNavigateBuy={(s) => openTrade('buy', typeof s === 'string' ? s : s?.symbol)}
            onNavigateSell={(s) => openTrade('sell', typeof s === 'string' ? s : s?.symbol)}
            onSwitchTab={handleLegacySwitchTab}
          />
        </Suspense>
      )}
    </AppShell>
  );
}

export default function MainApp(props) {
  return (
    <QueryClientProvider client={queryClient}>
      <MainAppInner {...props} />
    </QueryClientProvider>
  );
}
