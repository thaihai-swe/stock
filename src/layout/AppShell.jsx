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
    <div className="min-h-screen bg-[#F8F6F1] dark:bg-[#0E1512] text-[#12261E] dark:text-[#F4F1EA] flex flex-col transition-colors overflow-x-clip">
      {/* TOP HEADER — DEEP FOREST JADE */}
      <header className="sticky top-0 z-30 bg-[#0F3D2E] dark:bg-[#0B291F] text-[#F4F1EA] border-b border-[#18513E] dark:border-[#1B3A2E]">
        <div className="max-w-7xl mx-auto px-2.5 sm:px-6 h-14 flex items-center justify-between gap-2 sm:gap-3">
          {/* Brand + Desktop 4-Pillar Dropdown Nav */}
          <div className="flex items-center gap-3 lg:gap-5 min-w-0">
            <button
              type="button"
              onClick={() => navigateDirect('portfolio', 'positions')}
              className="flex items-center gap-2 font-extrabold text-sm sm:text-base tracking-tight text-[#F8F6F1] cursor-pointer shrink-0"
            >
              <span className="w-7 h-7 rounded-lg bg-[#B45309] text-[#FFFDF7] flex items-center justify-center shrink-0">
                <TrendingUp className="w-4 h-4" />
              </span>
              <span className="hidden sm:inline truncate">Stock Manager</span>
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
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#195944] text-white ring-1 ring-[#2E7A60]'
                          : 'text-[#C6DDD3] hover:text-white hover:bg-[#164D3B]'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{item.label}</span>
                      {hasChildren && (
                        <ChevronDown className={`w-3 h-3 opacity-70 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                      )}
                    </button>

                    {/* 1-Click Sub-Menu Dropdown */}
                    {hasChildren && isOpen && (
                      <div
                        className="absolute left-0 top-full pt-1.5 w-72 z-40"
                        onMouseEnter={() => handleOpenMenu(item.id)}
                        onMouseLeave={handleScheduleClose}
                      >
                        <div className="bg-[#FFFEFB] dark:bg-[#141E1A] rounded-xl border border-[#E4DDD0] dark:border-[#23332C] shadow-xl p-1.5 space-y-0.5">
                          {item.children.map(sub => {
                            const SubIcon = sub.icon;
                            const isSubActive = active && activeSubTab === sub.id;
                            return (
                              <button
                                key={sub.id}
                                type="button"
                                onClick={() => navigateDirect(item.id, sub.id)}
                                className={`w-full flex items-start gap-2.5 p-2.5 rounded-lg text-left transition-colors cursor-pointer ${
                                  isSubActive
                                    ? 'bg-[#E7F5EE] dark:bg-emerald-950/70 text-[#0F3D2E] dark:text-emerald-300'
                                    : 'text-[#12261E] dark:text-[#F4F1EA] hover:bg-[#F5F1E8] dark:hover:bg-[#1B2823]'
                                }`}
                              >
                                <span className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                                  isSubActive
                                    ? 'bg-[#0F3D2E] text-[#F8F6F1] dark:bg-emerald-700'
                                    : 'bg-[#F3EFE6] dark:bg-[#1B2823] text-[#3B4A42] dark:text-[#C9D4CE]'
                                }`}>
                                  <SubIcon className="w-3.5 h-3.5" />
                                </span>
                                <div className="min-w-0">
                                  <div className="text-xs font-bold leading-tight">{sub.label}</div>
                                  <div className="text-[11px] text-[#5C6860] dark:text-[#8FA399] mt-0.5 leading-snug">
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
          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            {onOpenCommandPalette && (
              <>
                <button
                  type="button"
                  onClick={onOpenCommandPalette}
                  className="lg:hidden w-8 h-8 rounded-lg flex items-center justify-center text-[#C6DDD3] hover:text-white hover:bg-[#164D3B] transition-colors cursor-pointer"
                  title="Tìm mã hoặc lệnh nhanh (Cmd/Ctrl + K)"
                  aria-label="Tìm nhanh"
                >
                  <Search className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={onOpenCommandPalette}
                  className="hidden lg:inline-flex items-center gap-2 h-8 px-2.5 rounded-lg bg-[#164D3B] hover:bg-[#1C5E48] text-[#D7EAE1] border border-[#256B53] text-xs transition-colors cursor-pointer"
                  title="Tìm mã hoặc lệnh nhanh (Cmd/Ctrl + K)"
                >
                  <Search className="w-3.5 h-3.5" />
                  <span>Tìm nhanh...</span>
                  <kbd className="text-[10px] font-mono px-1 py-0.2 rounded bg-[#0F3D2E] border border-[#2A785D] text-[#E6F4ED]">
                    ⌘K
                  </kbd>
                </button>
              </>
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
                    ? 'bg-[#B45309] text-[#FFFDF7]'
                    : 'text-[#C6DDD3] hover:text-white hover:bg-[#164D3B]'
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
                  ? 'bg-[#195944] text-white ring-1 ring-[#2E7A60]'
                  : 'text-[#C6DDD3] hover:text-white hover:bg-[#164D3B]'
              }`}
              title="Cài đặt"
              aria-label="Cài đặt"
            >
              <Settings className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={onToggleTheme}
              className="w-8 h-8 rounded-lg flex items-center justify-center text-[#C6DDD3] hover:text-amber-300 hover:bg-[#164D3B] transition-colors cursor-pointer"
              title="Đổi giao diện Sáng / Tối"
              aria-label="Đổi giao diện"
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={onRefresh}
              disabled={isRefreshing}
              className="w-8 h-8 rounded-lg flex items-center justify-center text-[#C6DDD3] hover:text-white hover:bg-[#164D3B] transition-colors cursor-pointer disabled:opacity-50"
              title="Làm mới dữ liệu"
              aria-label="Làm mới dữ liệu"
            >
              <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>
      </header>

      {/* MAIN CONTENT */}
      <main className="max-w-7xl w-full min-w-0 mx-auto px-3 sm:px-6 py-4 sm:py-6 flex-1 pb-24 md:pb-10">
        {children}
      </main>

      {/* MOBILE BOTTOM NAV (4 MÀN HÌNH CHÍNH + SAFE AREA) */}
      <nav
        className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-[#FFFEFB]/95 dark:bg-[#141E1A]/95 backdrop-blur-md border-t border-[#E4DDD0] dark:border-[#23332C] px-1.5 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] grid grid-cols-4 gap-1"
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
              className={`flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-lg text-[10px] transition-colors cursor-pointer ${
                active
                  ? 'bg-[#E7F5EE] dark:bg-emerald-950/60 text-[#0F3D2E] dark:text-emerald-300 font-bold'
                  : 'text-[#5C6860] dark:text-[#8FA399] font-semibold'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span className="truncate max-w-full">{item.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
