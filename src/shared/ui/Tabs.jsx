export default function Tabs({ items = [], activeId, onChange, className = '' }) {
  return (
    <div
      className={`flex sm:inline-flex items-center gap-1 p-1 rounded-xl bg-[#EFECE3] dark:bg-[#18241F] border border-[#E4DDD0] dark:border-[#23332C] overflow-x-auto no-scrollbar w-full sm:w-auto max-w-full ${className}`}
      role="tablist"
    >
      {items.map(item => {
        const Icon = item.icon;
        const active = item.id === activeId;
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(item.id)}
            className={`px-3 py-2 sm:py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-all cursor-pointer ${
              active
                ? 'bg-[#0F3D2E] text-[#F8F6F1] dark:bg-emerald-700 dark:text-white shadow-2xs'
                : 'text-[#526158] dark:text-[#8FA399] hover:text-[#12261E] dark:hover:text-[#F4F1EA]'
            }`}
          >
            {Icon && <Icon className="w-3.5 h-3.5 shrink-0" />}
            <span>{item.label}</span>
            {item.count !== undefined && (
              <span
                className={`text-[10px] px-1.5 py-0.2 rounded-md font-bold ${
                  active
                    ? 'bg-white/20 text-white'
                    : 'bg-[#E4DDD0] text-[#3B4A42] dark:bg-[#23332C] dark:text-[#C9D4CE]'
                }`}
              >
                {item.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
