const TONE_CLASSES = {
  neutral: 'bg-[#F3EFE6] text-[#3B4A42] dark:bg-[#1B2823] dark:text-[#C9D4CE] border-[#E4DDD0] dark:border-[#2A3D35]',
  positive: 'bg-[#E7F5EE] text-[#0F5132] dark:bg-emerald-950/60 dark:text-emerald-300 border-[#C5E6D5] dark:border-emerald-800/60',
  negative: 'bg-[#FDECEF] text-[#9F1239] dark:bg-rose-950/60 dark:text-rose-300 border-[#F7C7D0] dark:border-rose-800/60',
  warning: 'bg-[#FEF3C7] text-[#92400E] dark:bg-amber-950/60 dark:text-amber-300 border-[#F5D88A] dark:border-amber-800/60',
  info: 'bg-[#EAF3F0] text-[#0F3D2E] dark:bg-teal-950/60 dark:text-teal-300 border-[#C6DFD7] dark:border-teal-800/60',
  brand: 'bg-[#0F3D2E] text-[#F8F6F1] dark:bg-emerald-800 dark:text-[#F4F1EA] border-[#0F3D2E] dark:border-emerald-700',
};

export default function Badge({ children, tone = 'neutral', className = '' }) {
  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold border ${
        TONE_CLASSES[tone] || TONE_CLASSES.neutral
      } ${className}`}
    >
      {children}
    </span>
  );
}
