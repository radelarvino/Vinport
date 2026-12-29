import { ArrowLeft } from 'lucide-react';
import { Language, ThemeMode } from '../data/types';
import { COPY } from '../data/translations';
import { TesseractCanvas } from './TesseractCanvas';

interface NotFoundPageProps {
  language: Language;
  theme: ThemeMode;
  motionPaused: boolean;
  onBackHome: () => void;
}

export function NotFoundPage({ language, theme, motionPaused, onBackHome }: NotFoundPageProps) {
  const t = COPY[language].notFound;

  return (
    <main className="min-h-screen flex items-center justify-center px-5 py-16 bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <div className="max-w-[520px] w-full text-center">
        <div className="max-w-[200px] mx-auto mb-6">
          <TesseractCanvas
            theme={theme}
            motionPaused={motionPaused}
            activeCell={1}
            hoveredCell={null}
            ariaLabel="Tesseract 404"
            fallbackLabel="Tesseract 404"
          />
        </div>
        <p className="text-sm font-semibold tabular-nums text-[var(--text-muted)] mb-2">
          {t.code}
        </p>
        <h1 className="text-3xl sm:text-4xl font-bold tracking-tight mb-3">{t.title}</h1>
        <p className="text-sm sm:text-base text-[var(--text-secondary)] mb-8 leading-relaxed">
          {t.body}
        </p>
        <a
          href="/"
          onClick={(e) => {
            e.preventDefault();
            onBackHome();
          }}
          className="min-h-[46px] px-6 rounded-lg bg-[var(--accent-action-bg)] text-[var(--accent-action-fg)] hover:bg-[var(--accent-action-hover)] font-semibold text-sm inline-flex items-center gap-2 transition-colors whitespace-nowrap"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{t.backHome}</span>
        </a>
      </div>
    </main>
  );
}
