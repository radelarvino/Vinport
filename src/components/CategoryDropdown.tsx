import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, SlidersHorizontal } from 'lucide-react';
import { Language, ProjectCategory, ProjectItem } from '../data/types';
import { COPY } from '../data/translations';

interface CategoryDropdownProps {
  language: Language;
  value: ProjectCategory;
  projects: ProjectItem[];
  onChange: (category: ProjectCategory) => void;
}

const CATEGORIES: ProjectCategory[] = ['all', 'front-end', 'ui-ux', 'full-stack'];

export function CategoryDropdown({
  language,
  value,
  projects,
  onChange,
}: CategoryDropdownProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const t = COPY[language].portfolio;

  const getCount = (cat: ProjectCategory) =>
    cat === 'all' ? projects.length : projects.filter((p) => p.category === cat).length;

  useEffect(() => {
    if (!open) return;

    const onPointerDown = (e: MouseEvent | TouchEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        const currIdx = CATEGORIES.indexOf(value);
        const delta = e.key === 'ArrowDown' ? 1 : -1;
        const nextIdx = (currIdx + delta + CATEGORIES.length) % CATEGORIES.length;
        onChange(CATEGORIES[nextIdx]);
      }
    };

    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('touchstart', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('touchstart', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, value, onChange]);

  const activeCount = getCount(value);
  const prefixLabel = language === 'id' ? 'Kategori' : 'Category';

  return (
    <div ref={containerRef} className="relative z-30 self-start md:self-end shrink-0">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`${prefixLabel}: ${t.filters[value]}`}
        className={`min-h-[44px] px-4 rounded-xl border bg-[var(--bg-surface)] backdrop-blur-md text-sm inline-flex items-center gap-2.5 transition-all cursor-pointer shadow-sm whitespace-nowrap ${
          open
            ? 'border-[#1F4E5F] dark:border-[#5CE1E6] ring-2 ring-[#1F4E5F]/15 dark:ring-[#5CE1E6]/20'
            : 'border-[var(--border-strong)] hover:border-[#1F4E5F]/60 dark:hover:border-[#5CE1E6]/60'
        }`}
      >
        <SlidersHorizontal className="w-4 h-4 text-[#1F4E5F] dark:text-[#5CE1E6] shrink-0" />
        <span className="text-[var(--text-muted)] font-medium">{prefixLabel}:</span>
        <span className="font-semibold text-[var(--text-primary)]">{t.filters[value]}</span>
        <span className="text-xs font-medium tabular-nums text-[var(--text-muted)]">
          ({activeCount})
        </span>
        <ChevronDown
          className={`w-4 h-4 text-[var(--text-muted)] transition-transform duration-200 ml-0.5 ${
            open ? 'rotate-180 text-[#1F4E5F] dark:text-[#5CE1E6]' : ''
          }`}
        />
      </button>

      {open && (
        <div
          role="listbox"
          aria-label={language === 'id' ? 'Pilih kategori proyek' : 'Choose project category'}
          className="absolute left-0 md:left-auto md:right-0 mt-2 min-w-[232px] rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] backdrop-blur-xl shadow-[0_20px_48px_-16px_rgba(4,7,28,0.45)] p-1.5"
        >
          {CATEGORIES.map((cat) => {
            const active = value === cat;
            const count = getCount(cat);
            return (
              <button
                key={cat}
                type="button"
                role="option"
                aria-selected={active}
                onClick={() => {
                  onChange(cat);
                  setOpen(false);
                  triggerRef.current?.focus();
                }}
                className={`w-full min-h-[40px] px-3 rounded-lg text-sm flex items-center justify-between gap-4 transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#1F4E5F]/12 dark:bg-[#5CE1E6]/14 text-[var(--text-primary)] font-semibold'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-subtle)] hover:text-[var(--text-primary)] font-medium'
                }`}
              >
                <span className="inline-flex items-center gap-2.5">
                  <span className="w-4 h-4 flex items-center justify-center shrink-0">
                    {active && <Check className="w-4 h-4 text-[#1F4E5F] dark:text-[#5CE1E6]" />}
                  </span>
                  <span>{t.filters[cat]}</span>
                </span>
                <span className="text-xs tabular-nums text-[var(--text-muted)]">{count}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
