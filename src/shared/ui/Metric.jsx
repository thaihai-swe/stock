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
      className={`bg-[#FFFEFB] dark:bg-[#141E1A] rounded-xl border border-[#E4DDD0] dark:border-[#23332C] p-4 flex flex-col justify-between gap-2 transition-colors ${className}`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-bold uppercase tracking-wider text-[#6B746B] dark:text-[#8FA399]">
          {label}
        </span>
        {Icon && <Icon className="w-4 h-4 text-[#0F3D2E]/60 dark:text-emerald-400/70 shrink-0" />}
      </div>

      <div className="flex items-baseline justify-between gap-2 flex-wrap">
        <span className="text-lg sm:text-xl font-extrabold text-[#12261E] dark:text-[#F4F1EA] tracking-tight tabular-nums">
          {value}
        </span>
        {delta !== undefined && delta !== null && (
          <Badge tone={deltaTone || 'neutral'}>{delta}</Badge>
        )}
      </div>

      {subtext && (
        <div className="text-[11px] text-[#5C6860] dark:text-[#8FA399] truncate">{subtext}</div>
      )}
    </div>
  );
}
