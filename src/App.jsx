import { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import Dashboard from './components/Dashboard.jsx';
import AppHeader from './components/layout/AppHeader.jsx';
import MobileNavAndDrawer from './components/layout/MobileNavAndDrawer.jsx';
import { DashboardSkeleton, TabSkeleton } from './components/common/SkeletonLoader.jsx';
import { useTheme } from './context/ThemeContext.jsx';
import { useToast } from './context/ToastContext.jsx';
import {
  clearAuthToken,
  cloneDemoData,
  fetchCurrentUser,
  fetchData,
  loginGoogle,
  setAuthToken,
} from './utils/api.js';
import { parseUrlRoute, syncUrlRoute } from './utils/navigation.js';

// Nạp lười (Code Splitting) các Tab nặng để tối ưu dung lượng Bundle ban đầu
const PortfolioAnalyticsPage = lazy(() => import('./components/PortfolioAnalyticsPage.jsx'));
const ValuationDashboard = lazy(() => import('./components/ValuationDashboard.jsx'));
const MarketMacroHub = lazy(() => import('./components/MarketMacroHub.jsx'));
const TransactionHistory = lazy(() => import('./components/TransactionHistory.jsx'));
const TradeOrderView = lazy(() => import('./components/TradeOrderView.jsx'));
const Watchlist = lazy(() => import('./components/Watchlist.jsx'));
const Settings = lazy(() => import('./components/Settings.jsx'));
const LoginModal = lazy(() => import('./components/LoginModal.jsx'));

// Hover Prefetching: Nạp trước chunk trong RAM/Cache khi người dùng di chuột qua tab
const prefetchTab = (tabId) => {
  switch (tabId) {
    case 'analytics': import('./components/PortfolioAnalyticsPage.jsx'); break;
    case 'valuation': import('./components/ValuationDashboard.jsx'); break;
    case 'market':
    case 'macro':
      import('./components/MarketMacroHub.jsx');
      break;
    case 'history': import('./components/TransactionHistory.jsx'); break;
    case 'trade': import('./components/TradeOrderView.jsx'); break;
    case 'watchlist': import('./components/Watchlist.jsx'); break;
    case 'settings': import('./components/Settings.jsx'); break;
    default: break;
  }
};

const TABS = [
  // Cụm 1: Quản Trị Danh Mục & Hiệu Quả
  { id: 'dashboard', label: '📊 Danh Mục', shortLabel: 'Danh Mục', icon: '📊', group: 'portfolio' },
  { id: 'analytics', label: '📈 Hiệu Quả & Phân Tích', shortLabel: 'Hiệu Quả', icon: '📈', group: 'portfolio' },
  { id: 'trade', label: '⚡ Giao Dịch', shortLabel: 'Giao Dịch', icon: '⚡', group: 'portfolio' },
  { id: 'history', label: '📋 Lịch Sử', shortLabel: 'Lịch Sử', icon: '📋', group: 'portfolio' },

  // Cụm 2: Định Giá & Phân Tích Thị Trường
  { id: 'valuation', label: '🏢 Định Giá', shortLabel: 'Định Giá', icon: '🏢', group: 'research' },
  { id: 'market', label: '🌐 Thị Trường & Vĩ Mô', shortLabel: 'Thị Trường', icon: '🌐', group: 'research' },

  // Cụm 3: Theo Dõi
  { id: 'watchlist', label: '👁️ Theo Dõi', shortLabel: 'Theo Dõi', icon: '👁️', group: 'tools' },
];

const TAB_GROUPS = [
  {
    groupTitle: 'Quản Trị Danh Mục & Giao Dịch',
    items: [
      { id: 'dashboard', label: 'Danh Mục Nắm Giữ', icon: '📊', desc: 'Tài sản ròng NAV, danh sách nắm giữ, chặn lãi & cảnh báo' },
      { id: 'analytics', label: 'Hiệu Quả & Phân Tích', icon: '📈', desc: 'Factsheet hiệu quả, rủi ro, kịch bản What-If, X-Ray & tái cân bằng' },
      { id: 'trade', label: 'Giao Dịch, Cổ Tức & DCA', icon: '⚡', desc: 'Đặt lệnh mua/bán, cổ tức & lập kế hoạch DCA đa tầng' },
      { id: 'history', label: 'Lịch Sử Giao Dịch', icon: '📋', desc: 'Nhật ký mua/bán & bảng kiểm toán hiệu suất từng mã' },
    ]
  },
  {
    groupTitle: 'Định Giá & Phân Tích Chuyên Sâu',
    items: [
      { id: 'valuation', label: 'Định Giá Cổ Phiếu', icon: '🏢', desc: '10 mô hình định lượng (Graham, DCF, RIM, NAV...), 7 Vùng giá & BCTC 122+ chỉ tiêu' },
      { id: 'market', label: 'Thị Trường & Vĩ Mô', icon: '🌐', desc: 'VN-Index 25 năm, 10 nhóm ngành GICS, chu kỳ 5 pha, lợi suất TPCP & 95 chỉ số vĩ mô' },
    ]
  },
  {
    groupTitle: 'Tiện Ích & Cấu Hình Hệ Thống',
    items: [
      { id: 'watchlist', label: 'Danh Sách Theo Dõi', icon: '👁️', desc: 'Cảnh báo mốc giá mua/bán mục tiêu' },
      { id: 'settings', label: 'Cài Đặt & Dữ Liệu', icon: '⚙️', desc: 'Giao diện, backup JSON & sao lưu database' },
    ]
  }
];

export default function App({ hasGoogleClientId = false }) {
  // Khởi tạo trạng thái ban đầu từ URL (bảo lưu khi refresh F5 hoặc truy cập qua link)
  const initialRoute = parseUrlRoute();
  const [tab, setTab] = useState(initialRoute.tab);
  const [tradeType, setTradeType] = useState(initialRoute.tradeType || 'buy');
  const [buyInitial, setBuyInitial] = useState({
    symbol: initialRoute.tab === 'trade' && initialRoute.tradeType === 'buy' ? initialRoute.symbol : '',
    quantity: '',
    price: '',
  });
  const [sellInitial, setSellInitial] = useState({
    symbol: initialRoute.tab === 'trade' && initialRoute.tradeType === 'sell' ? initialRoute.symbol : '',
    quantity: '',
    price: '',
  });
  const [dcaInitialStock, setDcaInitialStock] = useState(
    initialRoute.tab === 'trade' && initialRoute.tradeType === 'dca' && initialRoute.symbol
      ? { symbol: initialRoute.symbol }
      : null
  );
  const [valuationInitialSymbol, setValuationInitialSymbol] = useState(
    initialRoute.tab === 'valuation' ? initialRoute.symbol : ''
  );
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [isTradeSheetOpen, setIsTradeSheetOpen] = useState(false);

  // Quản lý người dùng & Đăng nhập
  const [currentUser, setCurrentUser] = useState({
    id: 'demo',
    email: 'demo@stockmanager.app',
    name: 'Tài khoản Demo',
    isDemo: true,
  });
  const [isLoginModalOpen, setIsLoginModalOpen] = useState(false);
  const [isCloning, setIsCloning] = useState(false);
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const { showToast } = useToast();

  // Quản lý Dark Mode / Light Mode từ ThemeContext
  const { themeMode, effectiveTheme, isDark, setThemeMode, toggleTheme } = useTheme();

  // Lắng nghe phím ESC để đóng Drawer trên Desktop
  useEffect(() => {
    function handleKeyDown(e) {
      if (e.key === 'Escape' && isDrawerOpen) {
        setIsDrawerOpen(false);
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isDrawerOpen]);

  // Đảm bảo URL canonical chuẩn hóa khi tải trang lần đầu
  useEffect(() => {
    const route = parseUrlRoute();
    syncUrlRoute(route.tab, {
      symbol: route.symbol,
      tradeType: route.tradeType,
    }, true);
  }, []);

  // Lắng nghe sự kiện Back / Forward của trình duyệt để đổi tab tức thì (0ms)
  useEffect(() => {
    function handlePopState() {
      const route = parseUrlRoute();
      setTab(route.tab);
      if (route.tab === 'valuation') {
        if (route.symbol) setValuationInitialSymbol(route.symbol);
      } else if (route.tab === 'trade') {
        setTradeType(route.tradeType);
        if (route.symbol) {
          if (route.tradeType === 'buy') {
            setBuyInitial({ symbol: route.symbol, quantity: '', price: '' });
          } else if (route.tradeType === 'sell') {
            setSellInitial({ symbol: route.symbol, quantity: '', price: '' });
          } else if (route.tradeType === 'dca') {
            setDcaInitialStock({ symbol: route.symbol });
          }
        }
      }
      setIsDrawerOpen(false);
      setIsTradeSheetOpen(false);
    }

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const [data, setData] = useState({
    buyOrders: [],
    sellOrders: [],
    portfolio: [],
    dividends: [],
    corporateActions: [],
    watchlist: [],
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [authExpired, setAuthExpired] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  // Nhận diện lỗi hết hạn token hoặc không hợp lệ
  const isAuthError = useCallback((err) => {
    return Boolean(
      err?.status === 401 ||
      err?.isAuth ||
      (typeof err?.message === 'string' && (
        err.message.includes('hết hạn') ||
        err.message.includes('không hợp lệ') ||
        err.message.includes('Phiên đăng nhập') ||
        err.message.includes('401')
      ))
    );
  }, []);

  // Lắng nghe sự kiện toàn cục khi bất kỳ API call nào bị từ chối với HTTP 401
  useEffect(() => {
    let lastToast = 0;
    const handleGlobalAuthExpired = (e) => {
      setAuthExpired(true);
      setIsLoginModalOpen(true);
      const now = Date.now();
      if (now - lastToast > 4000) {
        lastToast = now;
        showToast(e.detail?.message || 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.', 'warning');
      }
    };
    window.addEventListener('auth:expired', handleGlobalAuthExpired);
    return () => window.removeEventListener('auth:expired', handleGlobalAuthExpired);
  }, [showToast]);

  const loadData = useCallback(async () => {
    try {
      const d = await fetchData();
      setData(d);
      setRefreshKey(k => k + 1);
      setError('');
      setAuthExpired(false);
    } catch (err) {
      if (isAuthError(err)) {
        setAuthExpired(true);
        setIsLoginModalOpen(true);
      }
      setError(err.message || 'Không thể kết nối server. Hãy đảm bảo server đang chạy.');
    } finally {
      setLoading(false);
    }
  }, [isAuthError]);

  // Kiểm tra phiên đăng nhập hiện tại khi khởi động
  const checkAuth = useCallback(async () => {
    try {
      const res = await fetchCurrentUser();
      if (res?.user) {
        setCurrentUser(res.user);
        setAuthExpired(false);
      }
    } catch (err) {
      console.warn('Không thể kiểm tra phiên đăng nhập:', err);
      if (isAuthError(err)) {
        setAuthExpired(true);
        setIsLoginModalOpen(true);
      }
    }
  }, [isAuthError]);

  useEffect(() => {
    checkAuth();
  }, [checkAuth]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Xử lý Đăng nhập Google hoặc Test User
  async function handleLoginSuccess(token) {
    setAuthToken(token);
    setAuthExpired(false);
    setError('');
    try {
      let userObj;
      if (token.startsWith('test-')) {
        userObj = {
          id: token,
          email: `${token}@test.local`,
          name: `Tài khoản Test (${token})`,
          isDemo: false,
        };
        setCurrentUser(userObj);
      } else {
        const res = await loginGoogle(token);
        userObj = res.user;
        setCurrentUser(userObj);
      }
      showToast(`Đăng nhập thành công! Chào mừng ${userObj.name}`, 'success');
      setLoading(true);
      await loadData();
    } catch (err) {
      showToast('Đăng nhập thất bại: ' + err.message, 'error');
    }
  }

  // Chuyển sang chế độ Demo
  async function handleSwitchToDemo() {
    setAuthToken('demo');
    setAuthExpired(false);
    setError('');
    const demoUser = {
      id: 'demo',
      email: 'demo@stockmanager.app',
      name: 'Tài khoản Demo',
      isDemo: true,
    };
    setCurrentUser(demoUser);
    showToast('Đã chuyển sang Chế độ Demo', 'info');
    setLoading(true);
    await loadData();
  }

  // Đăng xuất
  async function handleLogout() {
    clearAuthToken();
    setAuthExpired(false);
    setError('');
    const demoUser = {
      id: 'demo',
      email: 'demo@stockmanager.app',
      name: 'Tài khoản Demo',
      isDemo: true,
    };
    setCurrentUser(demoUser);
    showToast('Đã đăng xuất. Bạn đang ở Tài khoản Demo.', 'info');
    setLoading(true);
    await loadData();
  }

  // Sao chép danh mục mẫu sang tài khoản cá nhân
  async function handleCloneDemo() {
    if (currentUser?.isDemo) return;
    const confirmed = window.confirm(
      'Bạn có muốn sao chép toàn bộ danh mục mẫu từ tài khoản Demo vào tài khoản của bạn không? Các lệnh mẫu sẽ được thêm vào danh mục cá nhân của bạn.'
    );
    if (!confirmed) return;

    setIsCloning(true);
    try {
      await cloneDemoData();
      showToast('Đã sao chép 4 lệnh mẫu sang tài khoản của bạn thành công!', 'success');
      setLoading(true);
      await loadData();
    } catch (err) {
      showToast('Sao chép thất bại: ' + err.message, 'error');
    } finally {
      setIsCloning(false);
    }
  }

  // Đóng Drawer khi đổi tab hoặc bấm phím Escape
  useEffect(() => {
    function handleKeyDown(e) {
      if (e.key === 'Escape') {
        setIsDrawerOpen(false);
        setIsTradeSheetOpen(false);
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const totalRealizedPL = (data.sellOrders || []).reduce((s, o) => s + (o.profitLoss || 0), 0);

  function handleSelectBuy(symbolOrObj, quantity = '', price = '') {
    const sym = typeof symbolOrObj === 'object' && symbolOrObj !== null
      ? (symbolOrObj.symbol || '')
      : (symbolOrObj || '');
    if (typeof symbolOrObj === 'object' && symbolOrObj !== null) {
      setBuyInitial({
        symbol: symbolOrObj.symbol || '',
        quantity: symbolOrObj.quantity || '',
        price: symbolOrObj.price || '',
      });
    } else {
      setBuyInitial({ symbol: symbolOrObj || '', quantity, price });
    }
    setTradeType('buy');
    setTab('trade');
    syncUrlRoute('trade', { tradeType: 'buy', symbol: sym });
    setIsDrawerOpen(false);
    setIsTradeSheetOpen(false);
  }

  function handleSelectSell(symbolOrObj, quantity = '', price = '') {
    let sym = '';
    let qty = '';
    let prc = '';

    if (typeof symbolOrObj === 'object' && symbolOrObj !== null) {
      sym = symbolOrObj.symbol || '';
      qty = symbolOrObj.quantity || '';
      prc = symbolOrObj.price || '';
    } else {
      sym = symbolOrObj || '';
      qty = quantity || '';
      prc = price || '';
    }

    setSellInitial({ symbol: sym, quantity: qty, price: prc });
    setTradeType('sell');
    setTab('trade');
    syncUrlRoute('trade', { tradeType: 'sell', symbol: sym });
    setIsDrawerOpen(false);
    setIsTradeSheetOpen(false);
  }

  function handleSelectDca(stock) {
    const sym = (typeof stock === 'string' ? stock : stock?.symbol) || '';
    setDcaInitialStock(stock);
    setTradeType('dca');
    setTab('trade');
    syncUrlRoute('trade', { tradeType: 'dca', symbol: sym });
    setIsDrawerOpen(false);
    setIsTradeSheetOpen(false);
  }

  function switchTab(targetTab, param) {
    let finalTab = targetTab;
    let currentTradeType = tradeType;
    if (targetTab === 'buy' || targetTab === 'sell' || targetTab === 'dividend' || targetTab === 'dca') {
      currentTradeType = targetTab;
      setTradeType(targetTab);
      finalTab = 'trade';
      if (targetTab === 'dca' && param) {
        setDcaInitialStock(typeof param === 'string' ? { symbol: param } : param);
      }
    } else if (targetTab === 'strategy') {
      finalTab = 'dashboard';
    }
    setTab(finalTab);

    const routeParams = {};
    if (finalTab === 'valuation' && param) {
      setValuationInitialSymbol(param);
      routeParams.symbol = param;
    } else if (finalTab === 'trade') {
      routeParams.tradeType = currentTradeType;
      const sym = typeof param === 'string' ? param : param?.symbol;
      if (sym) routeParams.symbol = sym;
    }

    syncUrlRoute(finalTab, routeParams);

    if (finalTab !== 'trade') {
      setBuyInitial({ symbol: '', quantity: '', price: '' });
      setSellInitial({ symbol: '', quantity: '', price: '' });
      setDcaInitialStock(null);
    }
    setIsDrawerOpen(false);
    setIsTradeSheetOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  // Định dạng ngắn gọn cho P&L badge trên mobile
  function formatCompactMoney(amount) {
    const abs = Math.abs(amount);
    if (abs >= 1_000_000_000) return `${(amount / 1_000_000_000).toFixed(1)}tỷ`;
    if (abs >= 1_000_000) return `${(amount / 1_000_000).toFixed(1)}tr`;
    if (abs >= 1_000) return `${(amount / 1_000).toFixed(0)}k`;
    return `${amount}đ`;
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col font-sans text-slate-900 dark:text-slate-100 selection:bg-indigo-100 selection:text-indigo-800 transition-colors">
      {/* 0. DEMO NOTICE BANNER (Khi đang ở tài khoản Demo) */}
      {currentUser?.isDemo && !bannerDismissed && (
        <div className="bg-gradient-to-r from-amber-600 via-amber-500 to-orange-500 text-white text-xs py-1.5 px-3 border-b border-amber-600/30">
          <div className="w-[94%] sm:w-[95%] max-w-[2400px] mx-auto flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 flex-1 min-w-0">
              <span className="text-base shrink-0">👀</span>
              <span className="truncate text-[11px] sm:text-xs">
                Bạn đang ở <strong>Chế độ Demo</strong> (dữ liệu mẫu). Đăng nhập để quản lý danh mục đầu tư bảo mật riêng.
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setIsLoginModalOpen(true)}
                className="px-2.5 py-0.5 bg-white text-amber-900 hover:bg-amber-50 rounded-full font-bold text-[11px] transition-colors cursor-pointer shadow-2xs"
              >
                Đăng nhập
              </button>
              <button
                type="button"
                onClick={() => setBannerDismissed(true)}
                className="text-white/80 hover:text-white text-xs font-bold w-5 h-5 flex items-center justify-center rounded-full cursor-pointer"
                title="Đóng thông báo"
              >
                ✕
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 1 & 2. TOP HEADER & DESKTOP TAB BAR */}
      <AppHeader
        tabs={TABS}
        activeTab={tab}
        onSwitchTab={switchTab}
        onPrefetchTab={prefetchTab}
        sellOrdersCount={(data.sellOrders || []).length}
        totalRealizedPL={totalRealizedPL}
        currentUser={currentUser}
        onOpenLogin={() => setIsLoginModalOpen(true)}
        onSwitchToDemo={handleSwitchToDemo}
        onLogout={handleLogout}
        onCloneDemo={handleCloneDemo}
        isCloning={isCloning}
        isDark={isDark}
        themeMode={themeMode}
        onToggleTheme={toggleTheme}
        loading={loading}
        onReload={loadData}
        onOpenDrawer={() => setIsDrawerOpen(true)}
      />

      {/* 3. MAIN CONTENT (Có đệm đáy pb-24 trên mobile để không bị Bottom Bar che) */}
      <main className="w-[94%] sm:w-[95%] max-w-[2400px] mx-auto px-1.5 sm:px-4 py-4 sm:py-6 flex-1 pb-24 md:pb-8">
        {loading ? (
          <DashboardSkeleton />
        ) : error ? (
          authExpired || isAuthError({ message: error }) ? (
            <div className="bg-amber-50/90 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 rounded-3xl p-6 sm:p-8 text-center max-w-lg mx-auto my-10 shadow-sm">
              <div className="w-16 h-16 bg-amber-100 dark:bg-amber-900/50 border border-amber-200 dark:border-amber-800 rounded-2xl flex items-center justify-center mx-auto mb-4 text-3xl shadow-2xs">
                🔐
              </div>
              <h3 className="font-bold text-lg sm:text-xl text-gray-900 dark:text-white mb-2">
                Phiên Đăng Nhập Đã Hết Hạn
              </h3>
              <p className="text-xs sm:text-sm text-gray-600 dark:text-gray-300 leading-relaxed mb-4">
                Phiên làm việc của bạn đã hết hạn hoặc không còn hiệu lực. Vui lòng đăng nhập lại để tiếp tục đồng bộ dữ liệu danh mục của bạn, hoặc chuyển sang chế độ Demo để tiếp tục trải nghiệm.
              </p>
              <div className="mb-6 p-2.5 bg-amber-100/70 dark:bg-amber-900/30 rounded-xl text-[11px] font-mono text-amber-900 dark:text-amber-300 border border-amber-200/80 dark:border-amber-800/40 break-all text-left">
                {error}
              </div>
              <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => setIsLoginModalOpen(true)}
                  className="w-full sm:w-auto px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 active:bg-indigo-800 text-white rounded-xl text-xs sm:text-sm font-bold shadow-xs transition-colors flex items-center justify-center gap-2 cursor-pointer"
                >
                  <span>🔑</span>
                  <span>Đăng Nhập Lại</span>
                </button>
                <button
                  type="button"
                  onClick={handleSwitchToDemo}
                  className="w-full sm:w-auto px-5 py-2.5 bg-white dark:bg-gray-800 hover:bg-gray-50 dark:hover:bg-gray-700 active:bg-gray-100 dark:active:bg-gray-600 text-gray-700 dark:text-gray-200 border border-gray-300 dark:border-gray-600 rounded-xl text-xs sm:text-sm font-semibold shadow-2xs transition-colors flex items-center justify-center gap-2 cursor-pointer"
                >
                  <span>🏖️</span>
                  <span>Tiếp Tục Với Demo</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/50 text-red-700 dark:text-red-300 rounded-2xl p-6 text-center max-w-lg mx-auto my-8 shadow-xs">
              <p className="text-4xl mb-2">⚠️</p>
              <p className="font-bold text-base mb-1 text-red-800 dark:text-red-200">Không thể kết nối máy chủ</p>
              <p className="text-xs text-red-600 dark:text-red-400 bg-white/70 dark:bg-red-900/20 p-2.5 rounded-xl border border-red-100 dark:border-red-900/40 font-mono text-left break-all mb-4">
                {error}
              </p>
              <div className="flex items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={loadData}
                  className="px-4 py-2 bg-red-600 hover:bg-red-700 active:bg-red-800 text-white rounded-xl text-xs font-semibold shadow-xs cursor-pointer transition-colors"
                >
                  🔄 Thử lại
                </button>
              </div>
            </div>
          )
        ) : (
          <>
            {tab === 'dashboard' && (
              <Dashboard
                data={data}
                refreshKey={refreshKey}
                onSuccess={loadData}
                onNavigateBuy={handleSelectBuy}
                onNavigateDca={handleSelectDca}
                onNavigateSell={handleSelectSell}
                onSwitchTab={switchTab}
              />
            )}
            <Suspense fallback={<TabSkeleton />}>
              {tab === 'analytics' && (
                <PortfolioAnalyticsPage
                  data={data}
                  refreshKey={refreshKey}
                  onSuccess={loadData}
                  onNavigateBuy={handleSelectBuy}
                  onNavigateSell={handleSelectSell}
                  onSwitchTab={switchTab}
                />
              )}
              {(tab === 'market' || tab === 'macro') && (
                <MarketMacroHub
                  refreshKey={refreshKey}
                  initialSubTab={tab === 'macro' ? 'macro_regime' : 'vnindex'}
                />
              )}
              {tab === 'valuation' && (
                <ValuationDashboard
                  data={data}
                  refreshKey={refreshKey}
                  onSwitchTab={switchTab}
                  initialSymbol={valuationInitialSymbol}
                />
              )}
              {tab === 'trade' && (
                <TradeOrderView
                  initialType={tradeType}
                  onTypeChange={setTradeType}
                  portfolio={data.portfolio || []}
                  buyOrders={data.buyOrders || []}
                  sellOrders={data.sellOrders || []}
                  dividends={data.dividends || []}
                  corporateActions={data.corporateActions || []}
                  watchlist={data.watchlist || []}
                  buyInitial={buyInitial}
                  sellInitial={sellInitial}
                  dcaInitialStock={dcaInitialStock}
                  onNavigateBuy={handleSelectBuy}
                  onSuccess={() => {
                    setBuyInitial({ symbol: '', quantity: '', price: '' });
                    setSellInitial({ symbol: '', quantity: '', price: '' });
                    loadData();
                  }}
                />
              )}
              {tab === 'history' && (
                <TransactionHistory
                  data={data}
                  onSuccess={loadData}
                  onNavigateBuy={handleSelectBuy}
                  onNavigateSell={handleSelectSell}
                  onSwitchTab={switchTab}
                />
              )}
              {tab === 'watchlist' && (
                <Watchlist
                  watchlist={data.watchlist || []}
                  portfolio={data.portfolio || []}
                  refreshKey={refreshKey}
                  onSuccess={loadData}
                  onSelectBuy={handleSelectBuy}
                  onSelectSell={handleSelectSell}
                />
              )}
              {tab === 'settings' && (
                <Settings
                  data={data}
                  currentUser={currentUser}
                  onSuccess={loadData}
                />
              )}
            </Suspense>
          </>
        )}
      </main>

      {/* 4. FOOTER (Desktop & Tablet) */}
      <footer className="hidden md:block text-center text-xs text-slate-400 dark:text-slate-500 py-6 border-t border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 transition-colors">
        Hệ thống lưu trữ SQLite (Turso Cloud) · Khớp lệnh đa chiến lược (Min Cost / Max Cost / FIFO / Giá TB) · Phí & Thuế chuẩn TTCK Việt Nam
      </footer>

      {/* 5, 6 & 7. MOBILE BOTTOM NAV, QUICK TRADE SHEET & NAVIGATION DRAWER */}
      <MobileNavAndDrawer
        activeTab={tab}
        tabGroups={TAB_GROUPS}
        onSwitchTab={switchTab}
        onPrefetchTab={prefetchTab}
        portfolioCount={(data.portfolio || []).length}
        currentUser={currentUser}
        onOpenLogin={() => setIsLoginModalOpen(true)}
        onLogout={handleLogout}
        isDark={isDark}
        themeMode={themeMode}
        onSetThemeMode={setThemeMode}
        isTradeSheetOpen={isTradeSheetOpen}
        onSetTradeSheetOpen={setIsTradeSheetOpen}
        isDrawerOpen={isDrawerOpen}
        onSetDrawerOpen={setIsDrawerOpen}
      />

      {/* 8. MODAL ĐĂNG NHẬP */}
      {isLoginModalOpen && (
        <Suspense fallback={null}>
          <LoginModal
            isOpen={isLoginModalOpen}
            onClose={() => setIsLoginModalOpen(false)}
            currentUser={currentUser}
            onLoginSuccess={handleLoginSuccess}
            onSwitchToDemo={handleSwitchToDemo}
            hasGoogleClientId={hasGoogleClientId}
          />
        </Suspense>
      )}
    </div>
  );
}
