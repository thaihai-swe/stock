import {
  ArrowLeftRight,
  Briefcase,
  Eye,
  EyeOff,
  Globe,
  LayoutDashboard,
  Moon,
  RefreshCw,
  Search,
  Settings,
  Sparkles,
  Sun,
} from 'lucide-react';
import UserNav from '../components/UserNav.jsx';

export const NAV_ITEMS = [
  { id: 'today', label: 'Hôm Nay', icon: LayoutDashboard },
  { id: 'portfolio', label: 'Danh Mục', icon: Briefcase },
  { id: 'ledger', label: 'Giao Dịch', icon: ArrowLeftRight },
  { id: 'research', label: 'Nghiên Cứu', icon: Search },
  { id: 'market', label: 'Thị Trường', icon: Globe },
];

export default function AppShell({
  activeScreen,
  onSelectScreen,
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
  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col transition-colors">
      {/* TOP HEADER */}
      <header className="sticky top-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 h-14 flex items-center justify-between gap-3">
          {/* Brand + Desktop 5-Screen Nav */}
          <div className="flex items-center gap-6 min-w-0">
            <button
              type="button"
              onClick={() => onSelectScreen('today')}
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
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectScreen(item.id)}
                    onMouseEnter={() => onPrefetchScreen && onPrefetchScreen(item.id)}
                    onTouchStart={() => onPrefetchScreen && onPrefetchScreen(item.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                      active
                        ? 'bg-indigo-50 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800/70'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{item.label}</span>
                  </button>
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
              onClick={() => onSelectScreen('settings')}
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
              onClick={() => onSelectScreen(item.id)}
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
