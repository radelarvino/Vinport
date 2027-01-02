import { useEffect, useState } from 'react';
import { Menu, Moon, Sun, X } from 'lucide-react';
import { Language, ThemeMode } from '../data/types';
import { COPY } from '../data/translations';
import { BrandLogo } from './BrandLogo';

interface HeaderProps {
  language: Language;
  theme: ThemeMode;
  activeCell: number;
  onToggleTheme: () => void;
  onToggleLanguage: () => void;
  onNavigate: (sectionId: string, cell: number) => void;
  introPhase?: 'core' | 'reveal' | 'done';
}

export function Header({
  language,
  theme,
  activeCell,
  onToggleTheme,
  onToggleLanguage,
  onNavigate,
  introPhase = 'done',
}: HeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const t = COPY[language].nav;

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    if (menuOpen) {
      window.addEventListener('keydown', onKey);
    }
    return () => window.removeEventListener('keydown', onKey);
  }, [menuOpen]);

  const navItems = [
    { id: 'tentang', cell: 2, label: t.about },
    { id: 'portofolio', cell: 6, label: t.work },
    { id: 'kontak', cell: 8, label: t.contact },
  ];

  const handleNavClick = (id: string, cell: number) => {
    setMenuOpen(false);
    onNavigate(id, cell);
  };

  const navHidden = introPhase === 'core';

  return (
    <header
      aria-hidden={navHidden || undefined}
      className={`sticky top-0 z-40 w-full transition-[background-color,border-color,opacity,transform] ${
        navHidden
          ? 'duration-200 opacity-0 -translate-y-4 pointer-events-none'
          : 'duration-700 ease-out opacity-100 translate-y-0'
      } ${
        scrolled
          ? 'bg-[var(--header-bg)] backdrop-blur-lg border-b border-[var(--border-subtle)]'
          : 'bg-transparent border-b border-transparent'
      }`}
    >
      <div className="max-w-[1160px] mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Modern Animated Geometric Brand Logo */}
        <a
          href="#beranda"
          onClick={(e) => {
            e.preventDefault();
            handleNavClick('beranda', 1);
          }}
          className="inline-flex items-center rounded-full focus-visible:outline-offset-4 shrink-0"
        >
          <BrandLogo theme={theme} language={language} />
        </a>

        {/* Zone 2: Clean single-line text navigation links */}
        <nav
          aria-label="Navigasi utama"
          className="hidden md:flex items-center gap-7 text-sm font-medium text-[var(--text-secondary)]"
        >
          {navItems.map((item) => {
            const active =
              (item.id === 'tentang' && activeCell >= 2 && activeCell <= 5) ||
              (item.id === 'portofolio' && (activeCell === 6 || activeCell === 7)) ||
              (item.id === 'kontak' && activeCell === 8);
            return (
              <a
                key={item.id}
                href={`#${item.id}`}
                data-active={active}
                onClick={(e) => {
                  e.preventDefault();
                  handleNavClick(item.id, item.cell);
                }}
                className="nav-link-underline hover:text-[var(--text-primary)] transition-colors whitespace-nowrap shrink-0"
              >
                {item.label}
              </a>
            );
          })}
        </nav>

        {/* Zone 3: Language & Theme controls only (no animation toggle in nav) */}
        <div className="hidden md:flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onToggleLanguage}
            aria-label={t.languageLabel}
            className="h-10 px-3 rounded-lg text-xs font-semibold tabular-nums text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-subtle)] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            {language === 'id' ? 'ID' : 'EN'}
          </button>
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? t.lightMode : t.darkMode}
            title={theme === 'dark' ? t.lightMode : t.darkMode}
            className="w-10 h-10 rounded-lg flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-subtle)] transition-colors cursor-pointer shrink-0"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>

        {/* Mobile: Single menu toggle button */}
        <button
          type="button"
          onClick={() => setMenuOpen((prev) => !prev)}
          aria-expanded={menuOpen}
          aria-controls="mobile-nav-drawer"
          aria-label={menuOpen ? t.closeMenu : t.openMenu}
          className="md:hidden w-11 h-11 rounded-lg flex items-center justify-center text-[var(--text-primary)] hover:bg-[var(--bg-surface-subtle)] transition-colors cursor-pointer shrink-0"
        >
          {menuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {/* Mobile Drawer */}
      {menuOpen && (
        <div
          id="mobile-nav-drawer"
          className="md:hidden border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-5 py-5"
        >
          <nav aria-label="Menu ponsel" className="flex flex-col gap-1 mb-5">
            {navItems.map((item) => (
              <a
                key={item.id}
                href={`#${item.id}`}
                onClick={(e) => {
                  e.preventDefault();
                  handleNavClick(item.id, item.cell);
                }}
                className="min-h-[44px] flex items-center text-base font-medium text-[var(--text-primary)] border-b border-[var(--border-subtle)]"
              >
                {item.label}
              </a>
            ))}
          </nav>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onToggleTheme}
              className="min-h-[44px] px-4 rounded-lg border border-[var(--border-subtle)] text-sm font-medium text-[var(--text-primary)] flex items-center gap-2 cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              <span>{theme === 'dark' ? t.lightMode : t.darkMode}</span>
            </button>
            <button
              type="button"
              onClick={onToggleLanguage}
              className="min-h-[44px] px-4 rounded-lg border border-[var(--border-subtle)] text-sm font-semibold tabular-nums text-[var(--text-primary)] cursor-pointer"
            >
              {language === 'id' ? 'ID → EN' : 'EN → ID'}
            </button>
          </div>
        </div>
      )}
    </header>
  );
}
