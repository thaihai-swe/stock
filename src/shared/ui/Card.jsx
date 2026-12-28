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
      className={`min-w-0 bg-[#FFFEFB] dark:bg-[#141E1A] rounded-xl border border-[#E4DDD0] dark:border-[#23332C] transition-colors ${className}`}
    >
      {hasHeader && (
        <header className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-[#EDE7DB] dark:border-[#23332C] flex flex-wrap items-start justify-between gap-2.5 sm:gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              {Icon && (
                <span className="w-7 h-7 rounded-lg bg-[#F3EFE6] dark:bg-[#1B2823] text-[#0F3D2E] dark:text-emerald-400 flex items-center justify-center shrink-0">
                  <Icon className="w-4 h-4" />
                </span>
              )}
              {title && (
                <h2 className="text-sm sm:text-base font-bold text-[#12261E] dark:text-[#F4F1EA] tracking-tight">
                  {title}
                </h2>
              )}
              {badge}
            </div>
            {subtitle && (
              <p className="text-xs text-[#5C6860] dark:text-[#8FA399] mt-1">{subtitle}</p>
            )}
          </div>
          {action && <div className="w-full sm:w-auto shrink-0">{action}</div>}
        </header>
      )}
      <div className={bodyClassName ? bodyClassName : 'p-4 sm:p-5'}>{children}</div>
    </section>
  );
}
