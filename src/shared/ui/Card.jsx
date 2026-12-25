export default function Card({
  title,
  subtitle,
  icon: Icon,
  badge,
  action,
  children,
  className = '',
  bodyClassName = '',
}) {
  const hasHeader = title || subtitle || Icon || badge || action;
  return (
    <section
      className={`bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-2xs transition-colors ${className}`}
    >
      {hasHeader && (
        <header className="px-5 py-4 border-b border-slate-100 dark:border-slate-800/80 flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              {Icon && (
                <span className="w-7 h-7 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center justify-center shrink-0">
                  <Icon className="w-4 h-4" />
                </span>
              )}
              {title && (
                <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100 tracking-tight">
                  {title}
                </h2>
              )}
              {badge}
            </div>
            {subtitle && (
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{subtitle}</p>
            )}
          </div>
          {action && <div className="shrink-0">{action}</div>}
        </header>
      )}
      <div className={bodyClassName ? bodyClassName : 'p-5'}>{children}</div>
    </section>
  );
}
