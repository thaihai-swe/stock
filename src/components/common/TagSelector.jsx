import { useMemo, useState } from 'react';
import { Check, Plus, Tag, X } from 'lucide-react';

const THEME_MAP = {
  emerald: {
    activeTag: 'bg-[#0F3D2E] text-[#F8F6F1] border-[#0F3D2E] dark:bg-emerald-700 dark:border-emerald-700',
    hint: 'text-emerald-700 dark:text-emerald-400',
    focusRing: 'focus:ring-emerald-700/40',
  },
  rose: {
    activeTag: 'bg-[#BE123C] text-[#FFF5F6] border-[#BE123C]',
    hint: 'text-rose-600 dark:text-rose-400',
    focusRing: 'focus:ring-rose-500/40',
  },
  indigo: {
    activeTag: 'bg-[#0F3D2E] text-[#F8F6F1] border-[#0F3D2E] dark:bg-emerald-700 dark:border-emerald-700',
    hint: 'text-[#0F3D2E] dark:text-emerald-400',
    focusRing: 'focus:ring-emerald-700/40',
  },
  amber: {
    activeTag: 'bg-[#B45309] text-[#FFFDF7] border-[#B45309]',
    hint: 'text-amber-700 dark:text-amber-400',
    focusRing: 'focus:ring-amber-600/40',
  },
};

function normalizeTagItem(item) {
  if (typeof item === 'string') {
    return { key: item, value: item, display: item, title: undefined };
  }
  if (item && typeof item === 'object') {
    const val = item.label || item.shortLabel || item.id || '';
    return {
      key: item.id || val,
      value: val,
      display: item.shortLabel || item.label || item.id || '',
      title: item.desc || item.label || undefined,
    };
  }
  return null;
}

export default function TagSelector({
  tags = [],
  selectedTag = '',
  onSelect,
  onClear,
  label = 'Chiến Lược / Lý Do',
  labelHint = '(Chọn 1 thẻ)',
  placeholder = 'Nhập thẻ tùy chỉnh...',
  colorTheme = 'emerald',
  className = '',
}) {
  const [customTagInput, setCustomTagInput] = useState('');
  const themeStyles = THEME_MAP[colorTheme] || THEME_MAP.emerald;

  const normalizedTags = useMemo(() => {
    const raw = Array.isArray(tags) ? tags : (tags && typeof tags === 'object' ? Object.values(tags) : []);
    return raw.map(normalizeTagItem).filter(t => t && t.value);
  }, [tags]);

  const normalizedSelected = typeof selectedTag === 'object' && selectedTag !== null
    ? (selectedTag.label || selectedTag.shortLabel || selectedTag.id || '')
    : String(selectedTag || '');

  const isSelectedInList = normalizedTags.some(
    t => t.value === normalizedSelected || t.display === normalizedSelected || t.key === normalizedSelected
  );

  const handleSelect = (val) => {
    if (normalizedSelected === val) {
      if (onClear) onClear();
      else if (onSelect) onSelect('');
    } else if (onSelect) {
      onSelect(val);
    }
  };

  const handleAddCustom = (e) => {
    e?.preventDefault();
    const trimmed = customTagInput.trim();
    if (!trimmed) return;
    if (onSelect) onSelect(trimmed);
    setCustomTagInput('');
  };

  return (
    <div className={`space-y-2 ${className}`}>
      <div className="flex items-center justify-between gap-2">
        <label className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#3B4A42] dark:text-[#C9D4CE]">
          <Tag className="w-3.5 h-3.5 shrink-0 opacity-75" />
          <span>{label}</span>
          {labelHint && <span className={`text-[11px] font-semibold normal-case ${themeStyles.hint}`}>{labelHint}</span>}
        </label>
        {normalizedSelected && (
          <button
            type="button"
            onClick={() => (onClear ? onClear() : onSelect?.(''))}
            className="inline-flex items-center gap-0.5 text-[11px] text-rose-600 hover:text-rose-700 dark:text-rose-400 font-bold transition-colors cursor-pointer"
          >
            <X className="w-3 h-3" />
            <span>Bỏ chọn</span>
          </button>
        )}
      </div>

      <div className="flex flex-wrap gap-1.5">
        {normalizedTags.map((t) => {
          const isSelected = normalizedSelected === t.value || normalizedSelected === t.display;
          return (
            <button
              type="button"
              key={t.key}
              title={t.title}
              onClick={() => handleSelect(t.value)}
              className={`inline-flex items-center gap-1 text-xs px-2.5 py-1.5 rounded-lg font-bold transition-all cursor-pointer border ${
                isSelected
                  ? themeStyles.activeTag
                  : 'bg-[#F3EFE6] dark:bg-[#1B2823] text-[#3B4A42] dark:text-[#C9D4CE] border-[#E4DDD0] dark:border-[#2A3D35] hover:bg-[#E7E0D2] dark:hover:bg-[#23332C]'
              }`}
            >
              {isSelected && <Check className="w-3 h-3 shrink-0" />}
              <span>{t.display}</span>
            </button>
          );
        })}

        {normalizedSelected && !isSelectedInList && (
          <button
            type="button"
            onClick={() => (onClear ? onClear() : onSelect?.(''))}
            className={`inline-flex items-center gap-1 text-xs px-2.5 py-1.5 rounded-lg font-bold border cursor-pointer ${themeStyles.activeTag}`}
          >
            <Check className="w-3 h-3 shrink-0" />
            <span>{normalizedSelected}</span>
          </button>
        )}
      </div>

      <div className="flex gap-2 pt-1">
        <input
          value={customTagInput}
          onChange={(e) => setCustomTagInput(e.target.value)}
          placeholder={placeholder}
          className={`flex-1 bg-[#F8F6F1] dark:bg-[#18241F] border border-[#E4DDD0] dark:border-[#23332C] rounded-lg px-3 py-2 text-xs text-[#12261E] dark:text-[#F4F1EA] placeholder:text-[#7C8880] focus:outline-none focus:ring-2 ${themeStyles.focusRing} transition-all`}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              handleAddCustom(e);
            }
          }}
        />
        <button
          type="button"
          onClick={handleAddCustom}
          className="inline-flex items-center gap-1 text-xs bg-[#F3EFE6] dark:bg-[#1B2823] hover:bg-[#E7E0D2] dark:hover:bg-[#23332C] text-[#12261E] dark:text-[#F4F1EA] px-3 py-2 rounded-lg font-bold border border-[#E4DDD0] dark:border-[#2A3D35] transition-colors cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Thêm</span>
        </button>
      </div>
    </div>
  );
}
