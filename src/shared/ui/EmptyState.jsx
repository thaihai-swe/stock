export default function EmptyState({ icon: Icon, title, description, action }) {
  return (
    <div className="py-10 px-4 text-center flex flex-col items-center justify-center gap-2">
      {Icon && (
        <div className="w-11 h-11 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 flex items-center justify-center">
          <Icon className="w-5 h-5" />
        </div>
      )}
      <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">{title}</h3>
      {description && (
        <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md">{description}</p>
      )}
      {action && <div className="pt-2">{action}</div>}
    </div>
  );
}
