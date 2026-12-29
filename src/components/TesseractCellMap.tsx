import { SECTIONS } from '../data/translations';
import { Language } from '../data/types';

interface TesseractCellMapProps {
  language: Language;
  activeCell: number;
  heading: string;
  hint: string;
  cellWord: string;
  activeSuffix: string;
  onSelectCell: (sectionId: string, cell: number) => void;
  onHoverCell: (cell: number | null) => void;
}

export function TesseractCellMap({
  language,
  activeCell,
  heading,
  hint,
  cellWord,
  activeSuffix,
  onSelectCell,
  onHoverCell,
}: TesseractCellMapProps) {
  return (
    <div
      className="relative backdrop-blur-sm"
      aria-label={`${heading}: ${hint}`}
    >
      <div className="gradient-divider" aria-hidden="true" />
      <div className="max-w-[1160px] mx-auto px-5 sm:px-8 py-5">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 mb-4">
          <p className="text-xs font-medium tracking-wide text-[var(--text-muted)]">
            {heading} · {hint}
          </p>
          <p className="text-xs font-medium tabular-nums text-[var(--text-secondary)]">
            {cellWord} {String(activeCell).padStart(2, '0')} / 08 ·{' '}
            {SECTIONS[activeCell - 1]?.label[language]}
          </p>
        </div>
        <nav aria-label={heading}>
          <ul className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2">
            {SECTIONS.map((sec) => {
              const isActive = activeCell === sec.cell;
              return (
                <li key={sec.id}>
                  <button
                    type="button"
                    onClick={() => onSelectCell(sec.id, sec.cell)}
                    onMouseEnter={() => onHoverCell(sec.cell)}
                    onMouseLeave={() => onHoverCell(null)}
                    onFocus={() => onHoverCell(sec.cell)}
                    onBlur={() => onHoverCell(null)}
                    aria-current={isActive ? 'true' : undefined}
                    aria-label={`${cellWord} ${sec.cell}: ${sec.label[language]}${
                      isActive ? ` (${activeSuffix})` : ''
                    }`}
                    className={`w-full min-h-[44px] px-3 py-2.5 rounded-lg border text-left transition-all duration-200 cursor-pointer flex items-center justify-between gap-2 whitespace-nowrap ${
                      isActive
                        ? 'btn-primary-gradient border-transparent font-semibold'
                        : 'bg-[var(--bg-surface)]/45 text-[var(--text-secondary)] border-[var(--border-subtle)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <span className="text-xs tabular-nums opacity-80">
                      {String(sec.cell).padStart(2, '0')}
                    </span>
                    <span className="text-xs truncate">{sec.shortLabel[language]}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </nav>
      </div>
      <div className="gradient-divider" aria-hidden="true" />
    </div>
  );
}

interface FloatingCellRailProps {
  language: Language;
  activeCell: number;
  cellWord: string;
  onSelectCell: (sectionId: string, cell: number) => void;
}

export function FloatingCellRail({
  language,
  activeCell,
  cellWord,
  onSelectCell,
}: FloatingCellRailProps) {
  return (
    <aside
      aria-label="Navigasi sel cepat"
      className="hidden xl:flex fixed right-6 top-1/2 -translate-y-1/2 z-30 flex-col gap-2"
    >
      {SECTIONS.map((sec) => {
        const isActive = activeCell === sec.cell;
        return (
          <button
            key={sec.id}
            type="button"
            onClick={() => onSelectCell(sec.id, sec.cell)}
            aria-label={`${cellWord} ${sec.cell}: ${sec.label[language]}`}
            aria-current={isActive ? 'true' : undefined}
            className="group flex items-center justify-end gap-2.5 py-0.5 cursor-pointer"
          >
            <span
              className={`text-[11px] font-medium px-2 py-0.5 rounded bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)] transition-opacity duration-150 whitespace-nowrap ${
                isActive ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100'
              }`}
            >
              {String(sec.cell).padStart(2, '0')} · {sec.shortLabel[language]}
            </span>
            <span
              className={`block w-3 h-3 rounded-[3px] border transition-transform duration-150 ${
                isActive
                  ? 'bg-[var(--accent-action-bg)] border-[var(--accent-action-bg)] scale-110'
                  : 'bg-transparent border-[var(--border-strong)] group-hover:scale-110'
              }`}
            />
          </button>
        );
      })}
    </aside>
  );
}
