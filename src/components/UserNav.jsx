import { useState, useRef, useEffect } from 'react';
import {
  ChevronDown,
  Copy,
  Eye,
  Lock,
  LogIn,
  LogOut,
  RefreshCw,
} from 'lucide-react';

export default function UserNav({
  user,
  onOpenLogin,
  onSwitchToDemo,
  onLogout,
  onCloneDemo,
  isCloning,
}) {
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const dropdownRef = useRef(null);

  useEffect(() => {
    function handleClickOutside(e) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setDropdownOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  if (!user || user.isDemo) {
    return (
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={onOpenLogin}
          className="inline-flex items-center gap-1.5 h-8 px-2.5 bg-[#195944] hover:bg-[#216E55] text-[#FEF3C7] border border-[#2E7A60] rounded-lg text-xs font-semibold transition-colors cursor-pointer"
          title="Bạn đang ở tài khoản Demo. Bấm để đăng nhập."
        >
          <Eye className="w-3.5 h-3.5" />
          <span className="hidden xs:inline">Demo</span>
        </button>

        <button
          type="button"
          onClick={onOpenLogin}
          className="inline-flex items-center gap-1.5 h-8 px-3 bg-[#B45309] hover:bg-[#92400E] text-[#FFFDF7] rounded-lg text-xs font-bold transition-colors cursor-pointer"
        >
          <LogIn className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Đăng nhập</span>
        </button>
      </div>
    );
  }

  const initial = (user.name || user.email || 'U').charAt(0).toUpperCase();

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        type="button"
        onClick={() => setDropdownOpen(!dropdownOpen)}
        className="flex items-center gap-2 h-8 px-2 rounded-lg bg-[#164D3B] hover:bg-[#1C5E48] border border-[#256B53] transition-colors cursor-pointer text-left"
        aria-label="Thông tin tài khoản"
      >
        <div className="w-6 h-6 rounded-full bg-[#B45309] text-[#FFFDF7] font-bold flex items-center justify-center text-[11px]">
          {initial}
        </div>
        <div className="hidden sm:block leading-tight pr-0.5">
          <div className="text-xs font-bold text-[#F4F1EA] max-w-[110px] truncate">
            {user.name || user.email}
          </div>
        </div>
        <ChevronDown className="w-3.5 h-3.5 text-[#C6DDD3] hidden sm:inline" />
      </button>

      {dropdownOpen && (
        <div className="absolute right-0 mt-2 w-64 bg-[#FFFEFB] dark:bg-[#141E1A] rounded-xl shadow-xl border border-[#E4DDD0] dark:border-[#23332C] p-2 z-50">
          <div className="p-3 border-b border-[#EDE7DB] dark:border-[#23332C] mb-1">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-full bg-[#0F3D2E] text-[#F8F6F1] font-bold flex items-center justify-center text-sm">
                {initial}
              </div>
              <div className="overflow-hidden">
                <div className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                  {user.name}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {user.email || 'Tài khoản cá nhân'}
                </div>
              </div>
            </div>
            <div className="mt-2 inline-flex items-center gap-1 text-[10px] bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-100 dark:border-indigo-900/50 px-2 py-0.5 rounded-md font-semibold">
              <Lock className="w-2.5 h-2.5" />
              <span>Danh mục bảo mật riêng tư</span>
            </div>
          </div>

          <div className="space-y-0.5">
            <button
              type="button"
              onClick={() => {
                setDropdownOpen(false);
                onCloneDemo();
              }}
              disabled={isCloning}
              className="w-full text-left px-3 py-2 text-xs text-slate-700 dark:text-slate-200 hover:bg-indigo-50 dark:hover:bg-slate-800 hover:text-indigo-700 dark:hover:text-indigo-300 rounded-xl font-medium transition-colors flex items-center gap-2.5 cursor-pointer disabled:opacity-50"
            >
              <Copy className="w-3.5 h-3.5 shrink-0 text-indigo-500" />
              <div className="flex-1">
                <div>Sao chép dữ liệu Demo</div>
                <div className="text-[10px] text-slate-400">Lấy dữ liệu mẫu từ tài khoản demo</div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setDropdownOpen(false);
                onSwitchToDemo();
              }}
              className="w-full text-left px-3 py-2 text-xs text-amber-700 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/40 rounded-xl font-medium transition-colors flex items-center gap-2.5 cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5 shrink-0" />
              <div className="flex-1">
                <div>Xem tài khoản Demo</div>
                <div className="text-[10px] text-amber-600/80 dark:text-amber-500/80">Chuyển sang chế độ xem mẫu</div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setDropdownOpen(false);
                onOpenLogin();
              }}
              className="w-full text-left px-3 py-2 text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl font-medium transition-colors flex items-center gap-2.5 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5 shrink-0 text-slate-400" />
              <div>Đổi tài khoản khác</div>
            </button>

            <div className="h-px bg-slate-100 dark:bg-slate-800 my-1" />

            <button
              type="button"
              onClick={() => {
                setDropdownOpen(false);
                onLogout();
              }}
              className="w-full text-left px-3 py-2 text-xs text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-xl font-semibold transition-colors flex items-center gap-2.5 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5 shrink-0" />
              <div>Đăng xuất</div>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
