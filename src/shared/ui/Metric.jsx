import Badge from './Badge.jsx';

export default function Metric({
  label,
  value,
  subtext,
  delta,
  deltaTone,
  icon: Icon,
  className = '',
}) {
  return (
    <div
      className={`bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-4 flex flex-col justify-between gap-2 ${className}`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          {label}
        </span>
        {Icon && <Icon className="w-4 h-4 text-slate-400 dark:text-slate-500 shrink-0" />}
      </div>

      <div className="flex items-baseline justify-between gap-2 flex-wrap">
        <span className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white tracking-tight">
          {value}
        </span>
        {delta !== undefined && delta !== null && (
          <Badge tone={deltaTone || 'neutral'}>{delta}</Badge>
        )}
      </div>

      {subtext && (
        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{subtext}</div>
      )}
    </div>
  );
}
