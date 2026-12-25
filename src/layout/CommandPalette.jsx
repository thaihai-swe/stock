import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  BarChart2,
  Briefcase,
  EyeOff,
  FileText,
  Gift,
  Globe,
  LayoutDashboard,
  Moon,
  Plus,
  Search,
  Settings,
  X,
} from 'lucide-react';

export default function CommandPalette({
  isOpen,
  onClose,
  symbols = [],
  onSelectScreen,
  onOpenResearch,
  onOpenTrade,
  onOpenStockPerformance,
  onOpenReport,
  onToggleTheme,
  onTogglePrivacy,
}) {
  const [query, setQuery] = useState('');
  const inputRef = useRef(null);

  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [isOpen]);

  const actions = useMemo(() => {
    const base = [
      { id: 'nav_today', group: 'Màn hình', label: 'Mở Hôm Nay', icon: LayoutDashboard, run: () => onSelectScreen('today') },
      { id: 'nav_portfolio', group: 'Màn hình', label: 'Mở Danh Mục', icon: Briefcase, run: () => onSelectScreen('portfolio') },
      { id: 'nav_ledger', group: 'Màn hình', label: 'Mở Giao Dịch & Sổ Lệnh', icon: ArrowLeftRight, run: () => onSelectScreen('ledger') },
      { id: 'nav_research', group: 'Màn hình', label: 'Mở Nghiên Cứu & Bộ Lọc', icon: Search, run: () => onSelectScreen('research') },
      { id: 'nav_market', group: 'Màn hình', label: 'Mở Thị Trường & Vĩ Mô', icon: Globe, run: () => onSelectScreen('market') },
      { id: 'nav_settings', group: 'Màn hình', label: 'Mở Cài Đặt', icon: Settings, run: () => onSelectScreen('settings') },
      { id: 'act_buy', group: 'Thao tác nhanh', label: 'Ghi lệnh Mua mới', icon: Plus, run: () => onOpenTrade('buy') },
      { id: 'act_rights', group: 'Thao tác nhanh', label: 'Xử lý Sự kiện Quyền & Cổ tức', icon: Gift, run: () => onOpenTrade('rights') },
      ...(onOpenStockPerformance ? [{ id: 'act_stock_perf', group: 'Thao tác nhanh', label: 'Xem Hiệu Quả Đầu Tư Từng Cổ Phiếu', icon: BarChart2, run: onOpenStockPerformance }] : []),
      ...(onOpenReport ? [{ id: 'act_report', group: 'Thao tác nhanh', label: 'Xuất Báo Cáo Tổng Kết Tháng / Quý / Năm', icon: FileText, run: onOpenReport }] : []),
      { id: 'act_privacy', group: 'Tiện ích', label: 'Bật / Tắt Chế độ Ẩn Số Tiền (Privacy Mode)', icon: EyeOff, run: onTogglePrivacy },
      { id: 'act_theme', group: 'Tiện ích', label: 'Chuyển giao diện Sáng / Tối', icon: Moon, run: onToggleTheme },
    ];

    const stockItems = (symbols || []).map(sym => ({
      id: `stock_${sym}`,
      group: 'Tra cứu mã nhanh',
      label: `Mở hồ sơ định giá ${sym}`,
      keywords: sym,
      icon: Search,
      run: () => onOpenResearch(sym),
    }));

    return [...stockItems, ...base];
  }, [symbols, onSelectScreen, onOpenResearch, onOpenTrade, onOpenStockPerformance, onOpenReport, onToggleTheme, onTogglePrivacy]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return actions.slice(0, 10);

    const matches = actions.filter(
      a =>
        a.label.toLowerCase().includes(q) ||
        a.group.toLowerCase().includes(q) ||
        (a.keywords && a.keywords.toLowerCase().includes(q))
    );

    // Nếu người dùng gõ mã CP 3 ký tự chưa có trong danh mục/watchlist -> cho phép mở thẳng
    const upper = query.trim().toUpperCase();
    if (/^[A-Z0-9]{3,5}$/.test(upper) && !matches.some(m => m.id === `stock_${upper}`)) {
      matches.unshift({
        id: `direct_${upper}`,
        group: 'Tra cứu trực tiếp',
        label: `Mở hồ sơ định giá ${upper}`,
        icon: Search,
        run: () => onOpenResearch(upper),
      });
    }

    return matches.slice(0, 10);
  }, [actions, query, onOpenResearch]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-start justify-center pt-[12vh] px-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-center gap-2.5 px-4 py-3 border-b border-slate-100 dark:border-slate-800">
          <Search className="w-4 h-4 text-slate-400 shrink-0" />
          <input
            ref={inputRef}
            value={query}
            onChange={e => setQuery(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Escape') onClose();
              if (e.key === 'Enter' && filtered[0]) {
                filtered[0].run();
                onClose();
              }
            }}
            placeholder="Gõ mã CP (VD: FPT, HPG) hoặc lệnh nhanh..."
            className="w-full bg-transparent text-sm text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            className="w-6 h-6 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-80 overflow-y-auto p-2 space-y-1">
          {filtered.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400">
              Không tìm thấy lệnh hoặc mã cổ phiếu phù hợp.
            </div>
          ) : (
            filtered.map(item => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    item.run();
                    onClose();
                  }}
                  className="w-full px-3 py-2.5 rounded-xl flex items-center justify-between gap-3 text-left hover:bg-indigo-50 dark:hover:bg-indigo-950/50 text-slate-800 dark:text-slate-200 transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Icon className="w-4 h-4 text-indigo-500 shrink-0" />
                    <span className="text-xs sm:text-sm font-semibold truncate">{item.label}</span>
                  </div>
                  <span className="text-[10px] font-semibold text-slate-400 shrink-0">
                    {item.group}
                  </span>
                </button>
              );
            })
          )}
        </div>

        <div className="px-4 py-2 bg-slate-50 dark:bg-slate-800/60 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[10px] text-slate-400">
          <span>Enter để chọn · ESC để đóng</span>
          <span>Phím tắt: ⌘K / Ctrl+K</span>
        </div>
      </div>
    </div>
  );
}
