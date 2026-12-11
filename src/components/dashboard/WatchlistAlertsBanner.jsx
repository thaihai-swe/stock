export default function WatchlistAlertsBanner({
  alerts = [],
  onDismiss,
  onNavigateBuy,
  onNavigateSell,
  onSwitchTab,
}) {
  if (!alerts || alerts.length === 0) return null;

  return (
    <div className="bg-gradient-to-r from-amber-500/10 via-amber-500/5 to-emerald-500/10 dark:from-amber-500/20 dark:via-slate-900/60 dark:to-emerald-500/20 border border-amber-300/80 dark:border-amber-700/60 rounded-2xl p-4 shadow-sm animate-in fade-in duration-300">
      <div className="flex items-center justify-between gap-2 mb-2.5">
        <div className="flex items-center gap-2">
          <span className="text-lg animate-bounce">🔔</span>
          <h4 className="font-extrabold text-xs sm:text-sm text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
            <span>Tín Hiệu Mục Tiêu Watchlist</span>
            <span className="bg-amber-500 text-white text-[10px] font-bold px-1.5 py-0.2 rounded-full">
              {alerts.length}
            </span>
          </h4>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 text-xs px-2 py-0.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer transition-colors"
          title="Tạm ẩn cảnh báo"
        >
          ✕ Đóng
        </button>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
        {alerts.map((alt, idx) => (
          <div
            key={`${alt.symbol}-${alt.type}-${idx}`}
            className={`p-2.5 rounded-xl border flex items-center justify-between gap-2 text-xs ${
              alt.type === 'BUY'
                ? 'bg-emerald-50/90 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800/60 text-emerald-900 dark:text-emerald-200'
                : 'bg-rose-50/90 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800/60 text-rose-900 dark:text-rose-200'
            }`}
          >
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="font-black text-sm">{alt.symbol}</span>
                <span
                  className={`text-[10px] font-bold px-1.5 py-0.2 rounded-md ${
                    alt.type === 'BUY' ? 'bg-emerald-600 text-white' : 'bg-rose-600 text-white'
                  }`}
                >
                  {alt.type === 'BUY' ? '🛒 VÙNG MUA' : '💸 VÙNG BÁN'}
                </span>
              </div>
              <p className="text-[11px] opacity-85 mt-0.5 truncate">{alt.message}</p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {alt.type === 'BUY' ? (
                <button
                  type="button"
                  onClick={() => onNavigateBuy && onNavigateBuy(alt.symbol, '', alt.currentPrice)}
                  className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg text-[11px] shadow-xs cursor-pointer transition-transform active:scale-95"
                >
                  Mua ngay
                </button>
              ) : alt.isHolding ? (
                <button
                  type="button"
                  onClick={() => onNavigateSell && onNavigateSell(alt.symbol)}
                  className="px-2.5 py-1 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-lg text-[11px] shadow-xs cursor-pointer transition-transform active:scale-95"
                >
                  Chốt lời
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => onSwitchTab && onSwitchTab('watchlist')}
                className="text-[11px] text-gray-500 dark:text-gray-400 hover:underline px-1 cursor-pointer"
              >
                Xem
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
