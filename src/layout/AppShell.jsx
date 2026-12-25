import { useEffect, useRef, useState } from 'react';
import {
  Activity,
  ArrowLeftRight,
  BarChart2,
  Briefcase,
  ChevronDown,
  Eye,
  EyeOff,
  FileText,
  Filter,
  Gift,
  Globe,
  History,
  Layers,
  LayoutDashboard,
  Moon,
  RefreshCw,
  Search,
  Settings,
  Shield,
  Sparkles,
  Sun,
  TrendingUp,
} from 'lucide-react';
import UserNav from '../components/UserNav.jsx';

export const NAV_ITEMS = [
  { id: 'today', label: 'Hôm Nay', icon: LayoutDashboard },
  {
    id: 'portfolio',
    label: 'Danh Mục',
    icon: Briefcase,
    children: [
      { id: 'positions', label: 'Vị Thế Đang Giữ', desc: 'Tỷ trọng vốn, lãi/lỗ tạm tính & chặn lãi', icon: Briefcase },
      { id: 'stocks', label: 'Hiệu Quả Từng Mã', desc: 'Lãi/lỗ toàn thời gian, ROI & sổ cái FIFO từng mã', icon: BarChart2 },
      { id: 'performance', label: 'Báo Cáo Hiệu Quả (Factsheet)', desc: 'TWR/XIRR, ETF, Lợi nhuận theo kỳ & Expectancy', icon: TrendingUp },
      { id: 'risk', label: 'Rủi Ro & Phân Bổ', desc: 'Biểu đồ ngành, tái cân bằng & Stress Test', icon: Shield },
      { id: 'report', label: 'Xuất Báo Cáo Tháng / Quý / Năm', desc: 'Tờ tổng kết định kỳ & in PDF / Markdown', icon: FileText },
    ],
  },
  {
    id: 'ledger',
    label: 'Giao Dịch',
    icon: ArrowLeftRight,
    children: [
      { id: 'order', label: 'Đặt Lệnh Mua / Bán', desc: 'Ghi nhận giao dịch & tính khối lượng', icon: ArrowLeftRight },
      { id: 'history', label: 'Sổ Lệnh FIFO', desc: 'Lịch sử mua bán & đối chiếu lô khớp', icon: History },
      { id: 'rights', label: 'Quyền & Cổ Tức', desc: 'Cổ tức tiền/CP, quyền mua & chia tách', icon: Gift },
      { id: 'dca', label: 'Kế Hoạch DCA', desc: 'Lập lộ trình mua gom đa tầng', icon: Layers },
    ],
  },
  {
    id: 'research',
    label: 'Nghiên Cứu',
    icon: Search,
    children: [
      { id: 'profile', label: 'Hồ Sơ Định Giá Mã', desc: '7 vùng định giá, BCTC, DCF & AI', icon: Search },
      { id: 'screener', label: 'Bộ Lọc Cơ Hội', desc: 'Hội tụ 4G, tiền mặt ròng & bán tháo quá đà', icon: Filter },
      { id: 'watchlist', label: 'Danh Sách Theo Dõi', desc: 'Cảnh báo điểm mua & điểm bán kỳ vọng', icon: Eye },
    ],
  },
  {
    id: 'market',
    label: 'Thị Trường',
    icon: Globe,
    children: [
      { id: 'equities', label: 'VN-Index & 10 Ngành', desc: 'Nhiệt kế P/E 25 năm & luân chuyển ngành', icon: Activity },
      { id: 'macro', label: 'Kinh Tế Vĩ Mô', desc: 'Chu kỳ 5 pha, đường cong lợi suất & vàng', icon: Globe },
    ],
  },
];

export default function AppShell({
  activeScreen,
  activeSubTab = '',
  onSelectScreen,
  onNavigate,
  onPrefetchScreen,
  currentUser,
  onOpenLogin,
  onSwitchToDemo,
  onLogout,
  onCloneDemo,
  isCloning,
  isDark,
  onToggleTheme,
  privacyMode = false,
  onTogglePrivacy,
  onOpenCommandPalette,
  isRefreshing,
  onRefresh,
  children,
}) {
  const [openMenuId, setOpenMenuId] = useState(null);
  const closeTimerRef = useRef(null);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') setOpenMenuId(null);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    };
  }, []);

  const handleOpenMenu = (id) => {
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    setOpenMenuId(id);
    if (onPrefetchScreen) onPrefetchScreen(id);
  };

  const handleScheduleClose = () => {
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    closeTimerRef.current = setTimeout(() => setOpenMenuId(null), 140);
  };

  const navigateDirect = (screenId, subId = '') => {
    setOpenMenuId(null);
    if (onNavigate) {
      onNavigate(screenId, subId);
    } else {
      onSelectScreen(screenId);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col transition-colors">
      {/* TOP HEADER */}
      <header className="sticky top-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 h-14 flex items-center justify-between gap-3">
          {/* Brand + Desktop 5-Screen Dropdown Nav */}
          <div className="flex items-center gap-5 min-w-0">
            <button
              type="button"
              onClick={() => navigateDirect('today')}
              className="flex items-center gap-2 font-extrabold text-sm sm:text-base tracking-tight text-slate-900 dark:text-white cursor-pointer shrink-0"
            >
              <span className="w-7 h-7 rounded-lg bg-indigo-600 text-white flex items-center justify-center">
                <Sparkles className="w-4 h-4" />
              </span>
              <span>Stock Manager</span>
            </button>

            <nav className="hidden md:flex items-center gap-1" aria-label="Điều hướng chính">
              {NAV_ITEMS.map(item => {
                const Icon = item.icon;
                const active = activeScreen === item.id;
                const hasChildren = Array.isArray(item.children) && item.children.length > 0;
                const isOpen = openMenuId === item.id;

                return (
                  <div
                    key={item.id}
                    className="relative"
                    onMouseEnter={() => hasChildren ? handleOpenMenu(item.id) : (onPrefetchScreen && onPrefetchScreen(item.id))}
                    onMouseLeave={hasChildren ? handleScheduleClose : undefined}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        if (hasChildren) {
                          navigateDirect(item.id, item.children[0].id);
                        } else {
                          navigateDirect(item.id);
                        }
                      }}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                        active
                          ? 'bg-indigo-50 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800/70'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{item.label}</span>
                      {hasChildren && (
                        <ChevronDown className={`w-3 h-3 opacity-60 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                      )}
                    </button>

                    {/* 1-Click Sub-Menu Dropdown */}
                    {hasChildren && isOpen && (
                      <div
                        className="absolute left-0 top-full pt-1.5 w-72 z-40"
                        onMouseEnter={() => handleOpenMenu(item.id)}
                        onMouseLeave={handleScheduleClose}
                      >
                        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-700/80 shadow-xl p-1.5 space-y-0.5">
                          {item.children.map(sub => {
                            const SubIcon = sub.icon;
                            const isSubActive = active && activeSubTab === sub.id;
                            return (
                              <button
                                key={sub.id}
                                type="button"
                                onClick={() => navigateDirect(item.id, sub.id)}
                                className={`w-full flex items-start gap-2.5 p-2.5 rounded-xl text-left transition-colors cursor-pointer ${
                                  isSubActive
                                    ? 'bg-indigo-50 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300'
                                    : 'text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/80'
                                }`}
                              >
                                <span className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                                  isSubActive
                                    ? 'bg-indigo-600 text-white'
                                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                                }`}>
                                  <SubIcon className="w-3.5 h-3.5" />
                                </span>
                                <div className="min-w-0">
                                  <div className="text-xs font-bold leading-tight">{sub.label}</div>
                                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                                    {sub.desc}
                                  </div>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </nav>
          </div>

          {/* Right Controls */}
          <div className="flex items-center gap-1.5 shrink-0">
            {onOpenCommandPalette && (
              <button
                type="button"
                onClick={onOpenCommandPalette}
                className="hidden lg:inline-flex items-center gap-2 h-8 px-2.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-400 text-xs transition-colors cursor-pointer"
                title="Tìm mã hoặc lệnh nhanh (Cmd/Ctrl + K)"
              >
                <Search className="w-3.5 h-3.5" />
                <span>Tìm nhanh...</span>
                <kbd className="text-[10px] font-mono px-1 py-0.2 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                  ⌘K
                </kbd>
              </button>
            )}

            <UserNav
              user={currentUser}
              onOpenLogin={onOpenLogin}
              onSwitchToDemo={onSwitchToDemo}
              onLogout={onLogout}
              onCloneDemo={onCloneDemo}
              isCloning={isCloning}
            />

            {onTogglePrivacy && (
              <button
                type="button"
                onClick={onTogglePrivacy}
                className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
                  privacyMode
                    ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400'
                    : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
                title={privacyMode ? 'Đang ẩn số tiền — bấm để hiện lại' : 'Bật chế độ ẩn số tiền (Privacy Mode)'}
                aria-label="Ẩn hoặc hiện số tiền"
              >
                {privacyMode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            )}

            <button
              type="button"
              onClick={() => navigateDirect('settings')}
              onMouseEnter={() => onPrefetchScreen && onPrefetchScreen('settings')}
              className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
                activeScreen === 'settings'
                  ? 'bg-indigo-50 dark:bg-indigo-950/70 text-indigo-600 dark:text-indigo-300'
                  : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
              title="Cài đặt"
              aria-label="Cài đặt"
            >
              <Settings className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={onToggleTheme}
              className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:text-amber-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              title="Đổi giao diện Sáng / Tối"
              aria-label="Đổi giao diện"
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={onRefresh}
              disabled={isRefreshing}
              className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:text-indigo-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer disabled:opacity-50"
              title="Làm mới dữ liệu"
              aria-label="Làm mới dữ liệu"
            >
              <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>
      </header>

      {/* MAIN CONTENT */}
      <main className="max-w-7xl w-full mx-auto px-3 sm:px-6 py-5 sm:py-6 flex-1 pb-24 md:pb-10">
        {children}
      </main>

      {/* MOBILE BOTTOM NAV (5 MÀN HÌNH CHÍNH) */}
      <nav
        className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 px-1 py-1.5 grid grid-cols-5"
        aria-label="Điều hướng di động"
      >
        {NAV_ITEMS.map(item => {
          const Icon = item.icon;
          const active = activeScreen === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => navigateDirect(item.id, item.children?.[0]?.id || '')}
              className={`flex flex-col items-center justify-center gap-0.5 py-1 rounded-xl text-[10px] font-semibold transition-colors cursor-pointer ${
                active
                  ? 'text-indigo-600 dark:text-indigo-400'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
