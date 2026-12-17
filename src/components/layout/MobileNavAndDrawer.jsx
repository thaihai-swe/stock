export default function MobileNavAndDrawer({
  activeTab,
  tabGroups = [],
  onSwitchTab,
  onPrefetchTab,
  portfolioCount = 0,
  currentUser,
  onOpenLogin,
  onLogout,
  isDark = false,
  themeMode = 'system',
  onSetThemeMode,
  isTradeSheetOpen = false,
  onSetTradeSheetOpen,
  isDrawerOpen = false,
  onSetDrawerOpen,
}) {
  const isMenuTabActive = ['trade', 'history', 'market', 'macro', 'watchlist', 'settings'].includes(activeTab);

  return (
    <>
      {/* 1. MOBILE BOTTOM NAVIGATION BAR */}
      <nav
        aria-label="Thanh điều hướng dưới đáy màn hình"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 shadow-[0_-4px_20px_rgba(0,0,0,0.05)] pb-[env(safe-area-inset-bottom,8px)] transition-colors"
      >
        <div className="grid grid-cols-5 items-center h-16 max-w-lg mx-auto px-1">
          <button
            type="button"
            onClick={() => onSwitchTab('dashboard')}
            className={`flex flex-col items-center justify-center h-full transition-all cursor-pointer ${
              activeTab === 'dashboard'
                ? 'text-indigo-600 dark:text-indigo-400 font-bold'
                : 'text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 font-medium'
            }`}
          >
            <span className="text-xl leading-none">📊</span>
            <span className="text-[10px] mt-1 tracking-tight">Danh mục</span>
            {activeTab === 'dashboard' && <span className="w-1.5 h-1.5 bg-indigo-600 rounded-full mt-0.5" />}
          </button>

          <button
            type="button"
            onClick={() => onSwitchTab('analytics')}
            onMouseEnter={() => onPrefetchTab('analytics')}
            onTouchStart={() => onPrefetchTab('analytics')}
            className={`flex flex-col items-center justify-center h-full transition-all cursor-pointer ${
              activeTab === 'analytics'
                ? 'text-indigo-600 dark:text-indigo-400 font-bold'
                : 'text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 font-medium'
            }`}
          >
            <span className="text-xl leading-none">📈</span>
            <span className="text-[10px] mt-1 tracking-tight">Hiệu quả</span>
            {activeTab === 'analytics' && <span className="w-1.5 h-1.5 bg-indigo-600 rounded-full mt-0.5" />}
          </button>

          <div className="flex flex-col items-center justify-center -mt-4">
            <button
              type="button"
              onClick={() => onSetTradeSheetOpen(true)}
              onMouseEnter={() => onPrefetchTab('trade')}
              onTouchStart={() => onPrefetchTab('trade')}
              className="w-12 h-12 rounded-full bg-gradient-to-tr from-indigo-600 to-indigo-500 text-white shadow-md shadow-indigo-300/50 flex items-center justify-center active:scale-92 transition-all cursor-pointer border-2 border-white"
              title="Mở menu giao dịch Mua / Bán / DCA"
              aria-label="Giao dịch"
            >
              <span className="text-xl leading-none">⚡</span>
            </button>
            <span className="text-[10px] mt-1 font-bold text-indigo-700 dark:text-indigo-400 tracking-tight">Giao dịch</span>
          </div>

          <button
            type="button"
            onClick={() => onSwitchTab('valuation')}
            onMouseEnter={() => onPrefetchTab('valuation')}
            onTouchStart={() => onPrefetchTab('valuation')}
            className={`flex flex-col items-center justify-center h-full transition-all cursor-pointer ${
              activeTab === 'valuation'
                ? 'text-indigo-600 dark:text-indigo-400 font-bold'
                : 'text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 font-medium'
            }`}
          >
            <span className="text-xl leading-none">🏢</span>
            <span className="text-[10px] mt-1 tracking-tight">Định giá</span>
            {activeTab === 'valuation' && <span className="w-1.5 h-1.5 bg-indigo-600 rounded-full mt-0.5" />}
          </button>

          <button
            type="button"
            onClick={() => onSetDrawerOpen(true)}
            className={`flex flex-col items-center justify-center h-full transition-all cursor-pointer ${
              isMenuTabActive
                ? 'text-indigo-600 font-bold'
                : 'text-gray-400 hover:text-gray-600 dark:text-slate-400 dark:hover:text-slate-200 font-medium'
            }`}
          >
            <span className="text-xl leading-none">☰</span>
            <span className="text-[10px] mt-1 tracking-tight">Menu</span>
            {isMenuTabActive && <span className="w-1.5 h-1.5 bg-indigo-600 rounded-full mt-0.5" />}
          </button>
        </div>
      </nav>

      {/* 2. QUICK TRADE ACTION SHEET */}
      {isTradeSheetOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center">
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-xs transition-opacity"
            onClick={() => onSetTradeSheetOpen(false)}
          />
          <div className="relative bg-white dark:bg-slate-900 w-full max-w-sm rounded-t-3xl sm:rounded-3xl p-6 z-10 shadow-2xl animate-in slide-in-from-bottom-6 duration-200 border border-gray-100 dark:border-slate-800">
            <div className="w-12 h-1 bg-gray-200 dark:bg-slate-700 rounded-full mx-auto mb-4 sm:hidden" />
            <h3 className="font-extrabold text-gray-800 dark:text-white text-lg mb-1 flex items-center gap-2">
              <span>⚡</span> Chọn Loại Giao Dịch
            </h3>
            <p className="text-xs text-gray-400 dark:text-gray-400 mb-5">
              Khớp lệnh thông minh, ghi nhận cổ tức hoặc lập kế hoạch DCA
            </p>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => onSwitchTab('buy')}
                onMouseEnter={() => onPrefetchTab('trade')}
                className="p-3 rounded-2xl border-2 border-emerald-100 dark:border-emerald-900/50 bg-emerald-50/60 dark:bg-emerald-950/30 hover:bg-emerald-50 text-emerald-800 dark:text-emerald-300 flex flex-col items-center justify-center gap-1 active:scale-95 transition-all cursor-pointer text-center"
              >
                <span className="text-2xl">🛒</span>
                <span className="font-extrabold text-xs sm:text-sm">Mua Vào</span>
                <span className="text-[9px] text-emerald-600 dark:text-emerald-400">Thêm vị thế</span>
              </button>

              <button
                type="button"
                onClick={() => onSwitchTab('sell')}
                onMouseEnter={() => onPrefetchTab('trade')}
                className="p-3 rounded-2xl border-2 border-rose-100 dark:border-rose-900/50 bg-rose-50/60 dark:bg-rose-950/30 hover:bg-rose-50 text-rose-700 dark:text-rose-300 flex flex-col items-center justify-center gap-1 active:scale-95 transition-all cursor-pointer text-center"
              >
                <span className="text-2xl">💸</span>
                <span className="font-extrabold text-xs sm:text-sm">Bán Ra</span>
                <span className="text-[9px] text-rose-500 dark:text-rose-400">Chốt lời / Lỗ</span>
              </button>

              <button
                type="button"
                onClick={() => onSwitchTab('dividend')}
                onMouseEnter={() => onPrefetchTab('trade')}
                className="p-3 rounded-2xl border-2 border-amber-100 dark:border-amber-900/50 bg-amber-50/60 dark:bg-amber-950/30 hover:bg-amber-50 text-amber-800 dark:text-amber-300 flex flex-col items-center justify-center gap-1 active:scale-95 transition-all cursor-pointer text-center"
              >
                <span className="text-2xl">🎁</span>
                <span className="font-extrabold text-xs sm:text-sm">Cổ Tức</span>
                <span className="text-[9px] text-amber-600 dark:text-amber-400">Tiền & Thưởng</span>
              </button>

              <button
                type="button"
                onClick={() => onSwitchTab('dca')}
                onMouseEnter={() => onPrefetchTab('trade')}
                className="p-3 rounded-2xl border-2 border-indigo-100 dark:border-indigo-900/50 bg-indigo-50/60 dark:bg-indigo-950/30 hover:bg-indigo-50 text-indigo-800 dark:text-indigo-300 flex flex-col items-center justify-center gap-1 active:scale-95 transition-all cursor-pointer text-center"
              >
                <span className="text-2xl">🪜</span>
                <span className="font-extrabold text-xs sm:text-sm">Kế Hoạch DCA</span>
                <span className="text-[9px] text-indigo-600 dark:text-indigo-400">Mua gom đa tầng</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => onSetTradeSheetOpen(false)}
              className="w-full mt-4 py-3 bg-gray-100 dark:bg-slate-800 hover:bg-gray-200 dark:hover:bg-slate-700 text-gray-600 dark:text-gray-300 font-semibold rounded-xl text-xs transition-colors cursor-pointer"
            >
              Đóng
            </button>
          </div>
        </div>
      )}

      {/* 3. SLIDE-OVER FEATURE DRAWER */}
      {isDrawerOpen && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-xs transition-opacity duration-300"
            onClick={() => onSetDrawerOpen(false)}
          />
          <div className="relative w-full max-w-xs sm:max-w-sm md:max-w-md bg-white dark:bg-slate-900 border-l border-gray-200 dark:border-slate-800 h-full shadow-2xl z-10 flex flex-col animate-in slide-in-from-right duration-250">
            <div className="p-4 border-b border-gray-100 dark:border-slate-800 flex items-center justify-between bg-gradient-to-r from-gray-50 to-white dark:from-slate-900 dark:to-slate-950">
              <div className="flex items-center gap-2">
                <span className="text-2xl">📈</span>
                <div>
                  <h3 className="font-bold text-gray-800 dark:text-white text-sm">Menu Tính Năng</h3>
                  <p className="text-[11px] text-gray-400 dark:text-gray-500">{portfolioCount} mã trong danh mục · ESC để đóng</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onSetDrawerOpen(false)}
                className="w-8 h-8 rounded-full bg-gray-100 hover:bg-gray-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-gray-500 dark:text-gray-300 flex items-center justify-center font-bold text-sm cursor-pointer transition-colors"
                title="Đóng menu (ESC)"
              >
                ✕
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-6">
              <div className="p-3 bg-gray-50 dark:bg-slate-800/60 border border-gray-200/80 dark:border-slate-700/80 rounded-2xl flex items-center justify-between">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-full bg-indigo-600 text-white font-bold flex items-center justify-center text-xs shrink-0 shadow-2xs">
                    {(currentUser.name || 'U').charAt(0).toUpperCase()}
                  </div>
                  <div className="truncate">
                    <div className="text-xs font-bold text-gray-800 dark:text-white truncate">{currentUser.name}</div>
                    <div className="text-[10px] text-gray-400 dark:text-gray-400 truncate">
                      {currentUser.isDemo ? 'Chế độ Demo' : (currentUser.email || 'Tài khoản cá nhân')}
                    </div>
                  </div>
                </div>
                {currentUser.isDemo ? (
                  <button
                    onClick={() => {
                      onSetDrawerOpen(false);
                      onOpenLogin();
                    }}
                    className="px-2.5 py-1 bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold rounded-lg shrink-0 cursor-pointer shadow-xs"
                  >
                    Đăng nhập
                  </button>
                ) : (
                  <button
                    onClick={() => {
                      onSetDrawerOpen(false);
                      onLogout();
                    }}
                    className="px-2 py-1 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 text-[11px] font-bold rounded-lg shrink-0 cursor-pointer"
                  >
                    Đăng xuất
                  </button>
                )}
              </div>

              {tabGroups.map((group) => (
                <div key={group.groupTitle} className="space-y-2">
                  <h4 className="text-[11px] font-bold text-gray-400 dark:text-gray-500 uppercase tracking-wider px-2">
                    {group.groupTitle}
                  </h4>
                  <div className="space-y-1">
                    {group.items.map((item) => {
                      const isActive = activeTab === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => onSwitchTab(item.id)}
                          onMouseEnter={() => onPrefetchTab(item.id)}
                          onTouchStart={() => onPrefetchTab(item.id)}
                          className={`w-full p-2.5 rounded-xl flex items-center gap-3 text-left transition-all cursor-pointer ${
                            isActive
                              ? 'bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200/60 dark:border-indigo-800/60 text-indigo-900 dark:text-indigo-200 shadow-2xs'
                              : 'hover:bg-gray-50 dark:hover:bg-slate-800/60 text-gray-700 dark:text-gray-300'
                          }`}
                        >
                          <span className="text-2xl w-8 text-center shrink-0">{item.icon}</span>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between">
                              <span className={`text-xs font-bold ${isActive ? 'text-indigo-700 dark:text-indigo-300' : 'text-gray-800 dark:text-gray-200'}`}>
                                {item.label}
                              </span>
                              {isActive && (
                                <span className="text-[10px] font-bold bg-indigo-600 text-white px-1.5 py-0.2 rounded-md">
                                  Đang mở
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-gray-400 dark:text-gray-500 truncate mt-0.5">{item.desc}</p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>

            <div className="p-4 border-t border-gray-100 dark:border-slate-800 bg-gray-50/70 dark:bg-slate-900/90 text-xs text-gray-500 dark:text-gray-400 space-y-2">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-gray-400 dark:text-gray-500">Database Engine:</span>
                <span className="font-semibold text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200/40 dark:border-indigo-800/40 px-2 py-0.5 rounded-md">
                  SQLite Cloud (Turso)
                </span>
              </div>
              <div className="space-y-1.5 pt-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-gray-400 dark:text-gray-500">Giao diện (Theme):</span>
                  <span className="text-[10px] text-indigo-600 dark:text-indigo-400 font-semibold">
                    {themeMode === 'system' ? '💻 Hệ thống' : isDark ? '🌙 Tối' : '☀️ Sáng'}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1 bg-gray-100 dark:bg-slate-800 p-1 rounded-xl text-[11px]">
                  {[
                    { id: 'light', label: '☀️ Sáng' },
                    { id: 'dark', label: '🌙 Tối' },
                    { id: 'system', label: '💻 Tự động' },
                  ].map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => onSetThemeMode(m.id)}
                      className={`py-1 rounded-lg font-semibold transition-all cursor-pointer ${
                        themeMode === m.id
                          ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-300 shadow-2xs'
                          : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>
              <button
                type="button"
                onClick={() => onSetDrawerOpen(false)}
                className="w-full py-2.5 bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-700 hover:bg-gray-100 dark:hover:bg-slate-700 text-gray-700 dark:text-gray-200 rounded-xl font-semibold text-xs transition-colors cursor-pointer"
              >
                Đóng Menu (ESC)
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
