import { Fragment } from 'react';
import UserNav from '../UserNav.jsx';

function formatCompactMoney(amount) {
  const abs = Math.abs(amount);
  if (abs >= 1_000_000_000) return `${(amount / 1_000_000_000).toFixed(1)}tỷ`;
  if (abs >= 1_000_000) return `${(amount / 1_000_000).toFixed(1)}tr`;
  if (abs >= 1_000) return `${(amount / 1_000).toFixed(0)}k`;
  return `${amount}đ`;
}

export default function AppHeader({
  tabs = [],
  activeTab,
  onSwitchTab,
  onPrefetchTab,
  sellOrdersCount = 0,
  totalRealizedPL = 0,
  currentUser,
  onOpenLogin,
  onSwitchToDemo,
  onLogout,
  onCloneDemo,
  isCloning = false,
  isDark = false,
  themeMode = 'system',
  onToggleTheme,
  loading = false,
  onReload,
  onOpenDrawer,
}) {
  return (
    <header className="bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 sticky top-0 z-30 shadow-2xs">
      <div className="w-[94%] sm:w-[95%] max-w-[2400px] mx-auto px-2 sm:px-4">
        <div className="flex items-center justify-between h-14 gap-2">
          {/* Logo */}
          <div
            className="flex items-center gap-2 cursor-pointer active:scale-98 transition-transform select-none"
            onClick={() => onSwitchTab('dashboard')}
          >
            <span className="text-2xl drop-shadow-2xs">📈</span>
            <div className="leading-tight">
              <span className="font-extrabold text-slate-800 dark:text-white text-sm sm:text-base tracking-tight block">
                Stock Manager
              </span>
            </div>
          </div>

          {/* Khối Thông Tin & Nút Thao Tác Phía Phải */}
          <div className="flex items-center gap-1.5 sm:gap-2">
            {sellOrdersCount > 0 && (
              <div
                className={`flex items-center gap-1 text-xs font-bold px-2.5 py-1 rounded-full transition-all border ${
                  totalRealizedPL >= 0 ? 'badge-gain' : 'badge-loss'
                }`}
                title={`Tổng lãi/lỗ đã chốt: ${new Intl.NumberFormat('vi-VN').format(Math.round(totalRealizedPL))}đ`}
              >
                <span>{totalRealizedPL >= 0 ? '▲' : '▼'}</span>
                <span className="hidden sm:inline">
                  Lãi/Lỗ: {totalRealizedPL >= 0 ? '+' : ''}
                  {new Intl.NumberFormat('vi-VN').format(Math.round(totalRealizedPL))}đ
                </span>
                <span className="sm:hidden font-extrabold">
                  {totalRealizedPL >= 0 ? '+' : ''}{formatCompactMoney(Math.round(totalRealizedPL))}
                </span>
              </div>
            )}

            <UserNav
              user={currentUser}
              onOpenLogin={onOpenLogin}
              onSwitchToDemo={onSwitchToDemo}
              onLogout={onLogout}
              onCloneDemo={onCloneDemo}
              isCloning={isCloning}
            />

            <button
              type="button"
              onClick={() => onSwitchTab('settings')}
              onMouseEnter={() => onPrefetchTab('settings')}
              className={`w-9 h-9 flex items-center justify-center rounded-xl transition-colors cursor-pointer text-base ${
                activeTab === 'settings'
                  ? 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-800/60'
                  : 'text-gray-500 hover:text-indigo-600 dark:text-gray-300 dark:hover:text-indigo-400 hover:bg-gray-100 dark:hover:bg-slate-800'
              }`}
              title="Cài đặt hệ thống, dữ liệu & sao lưu"
              aria-label="Cài đặt hệ thống"
            >
              ⚙️
            </button>

            <button
              type="button"
              onClick={onToggleTheme}
              className="w-9 h-9 flex items-center justify-center rounded-xl text-gray-500 hover:text-amber-500 dark:text-gray-300 dark:hover:text-amber-400 hover:bg-gray-100 dark:hover:bg-slate-800 transition-colors cursor-pointer text-base"
              title={`Chuyển giao diện: Hiện tại ${isDark ? 'Tối' : 'Sáng'} (${themeMode === 'system' ? 'Theo hệ thống' : 'Cố định'}) — Phím tắt: Ctrl/Cmd + J`}
              aria-label="Chuyển chế độ giao diện"
            >
              {isDark ? '☀️' : '🌙'}
            </button>

            <button
              onClick={onReload}
              disabled={loading}
              className="w-9 h-9 flex items-center justify-center rounded-xl text-gray-500 hover:text-indigo-600 dark:text-gray-400 dark:hover:text-indigo-400 hover:bg-gray-100 dark:hover:bg-slate-800 active:bg-gray-200 transition-colors cursor-pointer disabled:opacity-50"
              title="Tải lại sổ lệnh cá nhân từ Database (Lệnh mua/bán, Cổ tức, Tiền mặt)"
              aria-label="Tải lại sổ lệnh cá nhân từ Database"
            >
              <span className={`text-base ${loading ? 'animate-spin' : ''}`}>🔄</span>
            </button>

            <button
              type="button"
              onClick={onOpenDrawer}
              className="flex items-center justify-center gap-1.5 h-9 px-2.5 sm:px-3 rounded-xl bg-gray-100 hover:bg-gray-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-gray-700 dark:text-gray-200 active:scale-95 transition-all cursor-pointer font-bold text-xs border border-gray-200/60 dark:border-slate-700/60 shadow-2xs"
              title="Mở toàn bộ danh mục tính năng (Phím tắt: ESC để đóng)"
              aria-label="Menu chức năng"
            >
              <span className="text-base leading-none">☰</span>
              <span className="hidden sm:inline font-semibold">Menu</span>
            </button>
          </div>
        </div>

        {/* DESKTOP TAB BAR */}
        <nav className="hidden md:flex items-center gap-1 -mb-px overflow-x-auto no-scrollbar pt-1">
          {tabs.map((t, idx) => {
            const prevTab = tabs[idx - 1];
            const showDivider = prevTab && prevTab.group !== t.group;
            const isTabActive = activeTab === t.id || (t.id === 'market' && activeTab === 'macro');
            return (
              <Fragment key={t.id}>
                {showDivider && (
                  <div className="h-4 w-px bg-gray-200 dark:bg-slate-700 mx-1 shrink-0 select-none self-center" />
                )}
                <button
                  onClick={() => onSwitchTab(t.id)}
                  onMouseEnter={() => onPrefetchTab(t.id)}
                  onTouchStart={() => onPrefetchTab(t.id)}
                  className={`px-3 py-2.5 text-xs font-semibold border-b-2 transition-all whitespace-nowrap cursor-pointer flex items-center gap-1.5 ${
                    isTabActive
                      ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400 bg-indigo-50/50 dark:bg-indigo-950/40 rounded-t-lg'
                      : 'border-transparent text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200 hover:bg-gray-50/80 dark:hover:bg-slate-800/60 rounded-t-lg'
                  }`}
                >
                  <span>{t.icon}</span>
                  <span>{t.label.replace(/^.*? /, '')}</span>
                </button>
              </Fragment>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
