import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, ArrowUpRight, Github, MessageSquare, RefreshCw, RotateCcw } from 'lucide-react';
import projectsData from './data/projects.json';
import { useGithubRepos } from './hooks/useGithubRepos';
import { COPY, SECTIONS } from './data/translations';
import { Language, ProjectCategory, ProjectItem, ThemeMode } from './data/types';
import { Header } from './components/Header';
import { IntroPhase, QuantumField3D } from './components/QuantumField3D';
import { CoreScreenPos, EmergencePortalFX, EmergenceState } from './components/EmergencePortalFX';
import { TesseractCanvas } from './components/TesseractCanvas';
import { TiltSurface } from './components/TiltSurface';
import { TechStackSection } from './components/TechStackSection';
import { ProjectCard } from './components/ProjectCard';
import { CategoryDropdown } from './components/CategoryDropdown';
import { ProjectModal } from './components/ProjectModal';
import { ContactForm } from './components/ContactForm';
import { JarvisAssistant } from './components/JarvisAssistant';
import { NotFoundPage } from './components/NotFoundPage';

const PROJECTS = projectsData as ProjectItem[];

function getInitialTheme(): ThemeMode {
  if (typeof window === 'undefined') return 'dark';
  try {
    const stored = localStorage.getItem('radel_theme');
    if (stored === 'light' || stored === 'dark') return stored;
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  } catch {
    return 'dark';
  }
}

function getInitialLanguage(): Language {
  if (typeof window === 'undefined') return 'id';
  try {
    const stored = localStorage.getItem('radel_lang');
    return stored === 'en' ? 'en' : 'id';
  } catch {
    return 'id';
  }
}

function getInitialMotionPaused(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const stored = localStorage.getItem('radel_motion_paused');
    if (stored === 'true') return true;
    if (stored === 'false') return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

function SpecializationGlyph({ index }: { index: number }) {
  if (index === 0) {
    // 4D Interactive Cube glyph
    return (
      <svg viewBox="0 0 40 40" className="w-10 h-10 mb-5" fill="none" aria-hidden="true">
        <rect x="6" y="6" width="20" height="20" rx="3" stroke="var(--accent-near)" strokeWidth="1.6" />
        <rect x="14" y="14" width="20" height="20" rx="3" stroke="var(--accent-far)" strokeOpacity="0.85" strokeWidth="1.6" />
        <line x1="6" y1="6" x2="14" y2="14" stroke="currentColor" strokeOpacity="0.35" />
        <line x1="26" y1="6" x2="34" y2="14" stroke="currentColor" strokeOpacity="0.35" />
        <line x1="6" y1="26" x2="14" y2="34" stroke="currentColor" strokeOpacity="0.35" />
        <line x1="26" y1="26" x2="34" y2="34" stroke="currentColor" strokeOpacity="0.35" />
      </svg>
    );
  }
  if (index === 1) {
    // Layered UI wireframe glyph
    return (
      <svg viewBox="0 0 40 40" className="w-10 h-10 mb-5" fill="none" aria-hidden="true">
        <rect x="5" y="7" width="30" height="26" rx="4" stroke="var(--accent-near)" strokeWidth="1.6" />
        <line x1="5" y1="15" x2="35" y2="15" stroke="currentColor" strokeOpacity="0.35" />
        <rect x="10" y="20" width="9" height="8" rx="2" stroke="var(--accent-far)" strokeWidth="1.4" />
        <rect x="22" y="20" width="8" height="8" rx="2" stroke="currentColor" strokeOpacity="0.4" />
      </svg>
    );
  }
  // Connected data mesh glyph
  return (
    <svg viewBox="0 0 40 40" className="w-10 h-10 mb-5" fill="none" aria-hidden="true">
      <circle cx="10" cy="11" r="4" stroke="var(--accent-near)" strokeWidth="1.6" />
      <circle cx="30" cy="11" r="4" stroke="var(--accent-far)" strokeWidth="1.6" />
      <circle cx="20" cy="29" r="4" stroke="var(--accent-near)" strokeWidth="1.6" />
      <line x1="14" y1="11" x2="26" y2="11" stroke="currentColor" strokeOpacity="0.35" />
      <line x1="12" y1="15" x2="18" y2="25" stroke="currentColor" strokeOpacity="0.35" />
      <line x1="28" y1="15" x2="22" y2="25" stroke="currentColor" strokeOpacity="0.35" />
    </svg>
  );
}

export default function App() {
  const [theme, setTheme] = useState<ThemeMode>(getInitialTheme);
  const [language, setLanguage] = useState<Language>(getInitialLanguage);
  const [motionPaused, setMotionPaused] = useState<boolean>(getInitialMotionPaused);
  const [activeCell, setActiveCell] = useState<number>(1);
  const [hoveredCell, setHoveredCell] = useState<number | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<ProjectCategory>('all');
  const [selectedProject, setSelectedProject] = useState<ProjectItem | null>(null);
  const [jarvisOpen, setJarvisOpen] = useState<boolean>(false);
  const [timelineProgress, setTimelineProgress] = useState<number>(0);
  const [railMetrics, setRailMetrics] = useState<{ top: number; height: number; x: number } | null>(null);
  const [contactDraft, setContactDraft] = useState<{ id: number; text: string } | null>(null);
  const [emergenceReplayKey, setEmergenceReplayKey] = useState<number>(0);
  const [introPhase, setIntroPhase] = useState<IntroPhase>(() =>
    getInitialMotionPaused() ? 'done' : 'core'
  );
  const [pathname, setPathname] = useState<string>(() =>
    typeof window !== 'undefined' ? window.location.pathname : '/'
  );

  const bgCoreScreenRef = useRef<CoreScreenPos>({ x: 0, y: 0, ready: false });
  const emergenceStateRef = useRef<EmergenceState>({
    active: false,
    progress: 1,
    originX: 0,
    originY: 0,
    currentX: 0,
    currentY: 0,
    targetX: 0,
    targetY: 0,
    currentScale: 1,
  });
  const timelineListRef = useRef<HTMLOListElement>(null);
  const dotRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const t = COPY[language];
  const isNotFound = (() => {
    const clean = pathname.replace(/\/+$/, '') || '/';
    if (clean === '/' || clean === '/index.html') return false;
    if (typeof window !== 'undefined' && window.location.hostname.endsWith('.github.io')) {
      const segs = clean.split('/').filter(Boolean);
      if (segs.length === 1 || (segs.length === 2 && segs[1] === 'index.html')) {
        return false;
      }
    }
    return true;
  })();

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem('radel_theme', theme);
    } catch {}
  }, [theme]);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = (e: MediaQueryListEvent) => {
      try {
        if (!localStorage.getItem('radel_theme')) {
          setTheme(e.matches ? 'dark' : 'light');
        }
      } catch {}
    };
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  useEffect(() => {
    document.documentElement.lang = language;
    document.title =
      language === 'id'
        ? 'Radel A. — Web Developer & Antarmuka Interaktif'
        : 'Radel A. — Web Developer & Interactive Interfaces';
    try {
      localStorage.setItem('radel_lang', language);
    } catch {}
  }, [language]);

  useEffect(() => {
    const root = document.documentElement;
    if (motionPaused) {
      root.classList.add('motion-paused');
    } else {
      root.classList.remove('motion-paused');
    }
  }, [motionPaused]);

  useEffect(() => {
    const onPop = () => setPathname(window.location.pathname);
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  // Opening choreography: animate the 3D tesseract core first, then release all UI assets & Arc Reactor emergence
  useEffect(() => {
    if (isNotFound) return;
    if (motionPaused) {
      setIntroPhase('done');
      return;
    }
    if (introPhase !== 'core') return;

    let cancelled = false;
    const finishCore = () => {
      if (!cancelled) setIntroPhase('reveal');
    };

    // Give the background tesseract core ~2.1s spotlight while webfonts finish loading in parallel
    const minTimer = window.setTimeout(() => {
      if (document.fonts && document.fonts.ready) {
        Promise.race([
          document.fonts.ready,
          new Promise((resolve) => window.setTimeout(resolve, 600)),
        ]).then(finishCore);
      } else {
        finishCore();
      }
    }, 2100);

    // Allow instant tap/key skip during opening core ignition
    const onSkip = () => {
      window.clearTimeout(minTimer);
      finishCore();
    };
    window.addEventListener('pointerdown', onSkip, { once: true });
    window.addEventListener('keydown', onSkip, { once: true });

    return () => {
      cancelled = true;
      window.clearTimeout(minTimer);
      window.removeEventListener('pointerdown', onSkip);
      window.removeEventListener('keydown', onSkip);
    };
  }, [introPhase, motionPaused, isNotFound]);

  useEffect(() => {
    if (introPhase !== 'reveal') return;
    const doneTimer = window.setTimeout(() => {
      setIntroPhase('done');
    }, 1500);
    return () => window.clearTimeout(doneTimer);
  }, [introPhase]);

  useEffect(() => {
    if (isNotFound) return;

    const sectionObserver = new IntersectionObserver(
      (entries) => {
        let bestEntry: IntersectionObserverEntry | null = null;
        for (const entry of entries) {
          if (entry.isIntersecting) {
            if (!bestEntry || entry.intersectionRatio > bestEntry.intersectionRatio) {
              bestEntry = entry;
            }
          }
        }
        if (bestEntry) {
          const match = SECTIONS.find((s) => s.id === bestEntry!.target.id);
          if (match) setActiveCell(match.cell);
        }
      },
      { rootMargin: '-25% 0px -45% 0px', threshold: [0.1, 0.35, 0.6] }
    );

    SECTIONS.forEach((sec) => {
      const el = document.getElementById(sec.id);
      if (el) sectionObserver.observe(el);
    });

    const revealObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            revealObserver.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.1 }
    );

    document.querySelectorAll('.reveal-block').forEach((el) => {
      revealObserver.observe(el);
    });

    return () => {
      sectionObserver.disconnect();
      revealObserver.disconnect();
    };
  }, [isNotFound]);

  useEffect(() => {
    if (isNotFound) return;

    const measureRail = () => {
      const list = timelineListRef.current;
      const dots = dotRefs.current.filter((d): d is HTMLSpanElement => d !== null);
      if (!list || dots.length < 2) {
        setRailMetrics(null);
        return;
      }
      const listRect = list.getBoundingClientRect();
      const firstRect = dots[0].getBoundingClientRect();
      const lastRect = dots[dots.length - 1].getBoundingClientRect();
      const firstCenterY = firstRect.top + firstRect.height / 2 - listRect.top;
      const lastCenterY = lastRect.top + lastRect.height / 2 - listRect.top;
      const centerX = firstRect.left + firstRect.width / 2 - listRect.left;
      setRailMetrics({
        top: firstCenterY,
        height: Math.max(0, lastCenterY - firstCenterY),
        x: centerX,
      });
    };

    let rafId = 0;
    const updateProgress = () => {
      rafId = 0;
      if (motionPaused) {
        setTimelineProgress(1);
        return;
      }
      const list = timelineListRef.current;
      const dots = dotRefs.current.filter((d): d is HTMLSpanElement => d !== null);
      if (!list || dots.length < 2) return;
      const firstRect = dots[0].getBoundingClientRect();
      const lastRect = dots[dots.length - 1].getBoundingClientRect();
      const startY = firstRect.top + firstRect.height / 2;
      const endY = lastRect.top + lastRect.height / 2;
      const span = Math.max(endY - startY, 1);
      const vh = window.innerHeight || 800;
      const focalY = vh * 0.68;
      const raw = (focalY - startY) / span;
      setTimelineProgress(Math.max(0, Math.min(1, raw)));
    };

    const onScroll = () => {
      if (!rafId) rafId = requestAnimationFrame(updateProgress);
    };

    const ro = typeof ResizeObserver !== 'undefined'
      ? new ResizeObserver(() => {
          measureRail();
          updateProgress();
        })
      : null;

    if (ro && timelineListRef.current) {
      ro.observe(timelineListRef.current);
    }

    measureRail();
    updateProgress();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', measureRail, { passive: true });
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      ro?.disconnect();
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', measureRail);
    };
  }, [isNotFound, motionPaused, language]);

  const {
    projects,
    repoCount,
    source: githubSource,
    syncing: githubSyncing,
    syncError: githubSyncError,
    refresh: refreshGithubRepos,
  } = useGithubRepos(PROJECTS);

  const filteredProjects = useMemo(() => {
    if (categoryFilter === 'all') return projects;
    return projects.filter((p) => p.category === categoryFilter);
  }, [categoryFilter, projects]);

  const handleNavigate = (sectionId: string, cell: number) => {
    setActiveCell(cell);
    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({ behavior: motionPaused ? 'auto' : 'smooth', block: 'start' });
    }
  };

  const handleBackHome = () => {
    const home =
      typeof window !== 'undefined' && window.location.hostname.endsWith('.github.io')
        ? `/${window.location.pathname.split('/').filter(Boolean)[0] || ''}/`
        : '/';
    window.history.pushState({}, '', home);
    setPathname(home);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleJumpToCategory = (category: Exclude<ProjectCategory, 'all'>) => {
    setCategoryFilter(category);
    handleNavigate('portofolio', 6);
  };

  if (isNotFound) {
    return (
      <NotFoundPage
        language={language}
        theme={theme}
        motionPaused={motionPaused}
        onBackHome={handleBackHome}
      />
    );
  }

  return (
    <div className="relative min-h-screen text-[var(--text-primary)]">
      <QuantumField3D
        theme={theme}
        motionPaused={motionPaused}
        coreScreenRef={bgCoreScreenRef}
        emergenceStateRef={emergenceStateRef}
        emergenceReplayKey={emergenceReplayKey}
        introPhase={introPhase}
      />
      <EmergencePortalFX
        theme={theme}
        motionPaused={motionPaused}
        emergenceStateRef={emergenceStateRef}
        bgCoreScreenRef={bgCoreScreenRef}
      />

      <a href="#main-content" className="skip-link">
        {t.skipToContent}
      </a>

      <div className="relative z-10">
        <Header
          language={language}
          theme={theme}
          activeCell={activeCell}
          onToggleTheme={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
          onToggleLanguage={() => setLanguage((prev) => (prev === 'id' ? 'en' : 'id'))}
          onNavigate={handleNavigate}
          introPhase={introPhase}
        />

        <main
          id="main-content"
          className={introPhase === 'core' ? 'pointer-events-none select-none' : ''}
        >
          {/* SEL 1: BERANDA — Unified Hero Stage (Text + Iron Man 4D Tesseract fused side-by-side, zero clipping) */}
          <section
            id="beranda"
            aria-labelledby="hero-heading"
            className="relative pt-8 pb-12 sm:pt-12 sm:pb-16 lg:pt-14 lg:pb-20 scroll-mt-16 overflow-x-clip"
          >
            {/* Unified continuous atmospheric gradient linking text and tesseract */}
            <div
              aria-hidden="true"
              className={`pointer-events-none absolute inset-0 transition-opacity duration-1000 ${
                introPhase === 'core' ? 'opacity-0' : 'opacity-100'
              }`}
              style={{
                background:
                  theme === 'dark'
                    ? 'radial-gradient(54% 85% at 74% 50%, rgba(100,219,226,0.095), rgba(230,173,74,0.055) 48%, transparent 76%)'
                    : 'radial-gradient(54% 85% at 74% 50%, rgba(27,85,99,0.085), rgba(155,108,34,0.045) 48%, transparent 76%)',
              }}
            />

            <div className="relative z-10 max-w-[1220px] mx-auto px-5 sm:px-8">
              <div className="grid grid-cols-1 md:grid-cols-[minmax(0,1.12fr)_minmax(0,0.88fr)] gap-8 md:gap-6 lg:gap-10 items-center">
                {/* Right beside headline on md/desktop, Top on mobile */}
                <div className="order-1 md:order-2 min-w-0 flex flex-col items-center">
                  <TesseractCanvas
                    theme={theme}
                    motionPaused={motionPaused}
                    activeCell={activeCell}
                    hoveredCell={hoveredCell}
                    ariaLabel={t.hero.tesseractAria}
                    fallbackLabel={t.hero.fallbackLabel}
                    onCoreClick={() => setJarvisOpen(true)}
                    bgCoreScreenRef={bgCoreScreenRef}
                    emergenceStateRef={emergenceStateRef}
                    emergenceReplayKey={emergenceReplayKey}
                    holdEmergence={introPhase === 'core'}
                  />
                  <p
                    className={`mt-2 pb-1 text-xs text-[var(--text-muted)] text-center tabular-nums max-w-[360px] leading-relaxed transition-[opacity,transform] duration-700 ease-out delay-500 ${
                      introPhase === 'core'
                        ? 'opacity-0 translate-y-2'
                        : 'opacity-100 translate-y-0'
                    }`}
                  >
                    {t.hero.tesseractCaption} ·{' '}
                    <button
                      type="button"
                      onClick={() => setJarvisOpen(true)}
                      className="underline underline-offset-4 hover:text-[var(--text-primary)] cursor-pointer"
                    >
                      {language === 'id' ? 'Klik inti untuk J.A.R.V.I.S.' : 'Click core for J.A.R.V.I.S.'}
                    </button>
                    {!motionPaused && (
                      <>
                        {' '}·{' '}
                        <button
                          type="button"
                          onClick={() => setEmergenceReplayKey((k) => k + 1)}
                          className="inline-flex items-center gap-1 underline underline-offset-4 hover:text-[var(--text-primary)] cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" aria-hidden="true" />
                          <span>{language === 'id' ? 'Putar ulang 4D' : 'Replay 4D'}</span>
                        </button>
                      </>
                    )}
                  </p>
                </div>

                {/* Left text column strictly constrained with min-w-0 so zero text ever clips */}
                <div className="order-2 md:order-1 min-w-0">
                  <p
                    className={`text-sm font-medium text-[var(--text-muted)] mb-3.5 transition-[opacity,transform] duration-700 ease-out delay-150 ${
                      introPhase === 'core'
                        ? 'opacity-0 translate-y-3'
                        : 'opacity-100 translate-y-0'
                    }`}
                  >
                    {t.hero.kicker}
                  </p>
                  <h1
                    id="hero-heading"
                    className={`text-[clamp(2rem,4.1vw,3.75rem)] font-bold tracking-tight leading-[1.08] headline-gradient break-words transition-[opacity,transform] duration-700 ease-out delay-[250ms] ${
                      introPhase === 'core'
                        ? 'opacity-0 translate-y-4'
                        : 'opacity-100 translate-y-0'
                    }`}
                  >
                    {t.hero.title}
                  </h1>
                  <p
                    className={`mt-4 text-base sm:text-lg leading-relaxed text-[var(--text-secondary)] max-w-[46ch] transition-[opacity,transform] duration-700 ease-out delay-[350ms] ${
                      introPhase === 'core'
                        ? 'opacity-0 translate-y-3'
                        : 'opacity-100 translate-y-0'
                    }`}
                  >
                    {t.hero.subtitle}
                  </p>
                  <div
                    className={`mt-7 flex flex-wrap items-center gap-3 transition-[opacity,transform] duration-700 ease-out delay-500 ${
                      introPhase === 'core'
                        ? 'opacity-0 translate-y-3'
                        : 'opacity-100 translate-y-0'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleNavigate('portofolio', 6)}
                      className="btn-primary-gradient min-h-[46px] px-5 sm:px-6 rounded-lg font-semibold text-sm inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
                    >
                      <span>{t.hero.primaryCta}</span>
                      <ArrowDown className="w-4 h-4" />
                    </button>
                    <a
                      href="/api/cv"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[46px] px-5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)]/55 text-[var(--text-primary)] hover:bg-[var(--bg-surface-subtle)] font-semibold text-sm inline-flex items-center gap-2 transition-colors whitespace-nowrap"
                    >
                      <span>{t.hero.secondaryCta}</span>
                      <ArrowUpRight className="w-4 h-4" />
                    </a>
                    <button
                      type="button"
                      onClick={() => setJarvisOpen(true)}
                      className="min-h-[46px] px-4 rounded-lg text-sm font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <MessageSquare className="w-4 h-4" />
                      <span>J.A.R.V.I.S.</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </section>

          <div
            className={`transition-opacity duration-1000 ease-out delay-500 ${
              introPhase === 'core' ? 'opacity-0' : 'opacity-100'
            }`}
          >

          {/* SEL 2: TENTANG — Compact Semi-Anonymous Profile Card (Roadmap removed per user request) */}
          <section
            id="tentang"
            aria-labelledby="heading-tentang"
            className="py-16 sm:py-24 scroll-mt-16"
          >
            <div className="max-w-[980px] mx-auto px-5 sm:px-8 reveal-block">
              <TiltSurface
                motionPaused={motionPaused}
                intensity={2}
                className="rounded-2xl p-6 sm:p-9"
              >
                <div className="flex flex-col sm:flex-row sm:items-start gap-6 sm:gap-8">
                  {/* Compact sleek monogram avatar */}
                  <div className="shrink-0 flex flex-col items-start sm:items-center gap-2">
                    <svg
                      viewBox="0 0 128 128"
                      className="w-24 h-24 sm:w-28 sm:h-28 rounded-2xl shadow-sm"
                      role="img"
                      aria-label="Monogram profil semi-anonim RA"
                    >
                      <rect width="128" height="128" rx="22" fill={theme === 'dark' ? '#0b1122' : '#1b3540'} />
                      <circle cx="64" cy="64" r="48" stroke={theme === 'dark' ? '#64DBE2' : '#96C2C7'} strokeOpacity="0.34" strokeDasharray="5 5" />
                      <circle cx="64" cy="64" r="40" stroke={theme === 'dark' ? '#E6AD4A' : '#CFA35B'} strokeOpacity="0.56" strokeDasharray="16 10" />
                      <rect x="28" y="28" width="72" height="72" rx="6" stroke={theme === 'dark' ? '#E6AD4A' : '#CFA35B'} strokeOpacity="0.52" strokeWidth="1.2" fill="none" />
                      <rect x="40" y="40" width="48" height="48" rx="4" stroke={theme === 'dark' ? '#64DBE2' : '#96C2C7'} strokeOpacity="0.82" strokeWidth="1.2" fill={theme === 'dark' ? 'rgba(100,219,226,0.08)' : 'rgba(150,194,199,0.1)'} />
                      <text
                        x="64"
                        y="73"
                        textAnchor="middle"
                        fill="#F5F2EB"
                        fontFamily="Bricolage Grotesque, system-ui, sans-serif"
                        fontSize="26"
                        fontWeight="700"
                      >
                        RA
                      </text>
                    </svg>
                    <p className="text-[11px] text-[var(--text-muted)] max-w-[140px] sm:text-center leading-snug">
                      {t.about.photoNote}
                    </p>
                  </div>

                  <div className="min-w-0 flex-1">
                    <h2
                      id="heading-tentang"
                      className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text-primary)] mb-3.5"
                    >
                      {t.about.title}
                    </h2>
                    <p className="text-base leading-relaxed text-[var(--text-secondary)] max-w-[60ch]">
                      {t.about.bio}
                    </p>

                    <div className="mt-7 pt-5 border-t hairline-divider">
                      <dl className="grid grid-cols-1 sm:grid-cols-2 gap-5 text-sm">
                        <div>
                          <dt className="text-xs font-medium text-[var(--text-muted)] mb-1">
                            {t.about.educationLabel}
                          </dt>
                          <dd className="text-[var(--text-primary)] font-medium">
                            {t.about.educationValue}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-xs font-medium text-[var(--text-muted)] mb-1">
                            {t.about.focusLabel}
                          </dt>
                          <dd className="text-[var(--text-primary)] font-medium">
                            {t.about.focusValue}
                          </dd>
                        </div>
                        <div className="sm:col-span-2">
                          <dt className="text-xs font-medium text-[var(--text-muted)] mb-1">
                            {t.about.availabilityLabel}
                          </dt>
                          <dd className="text-[var(--text-secondary)]">{t.about.availabilityValue}</dd>
                        </div>
                      </dl>

                      <div className="mt-6 flex flex-wrap gap-3">
                        <a
                          href="/api/cv"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn-primary-gradient min-h-[44px] px-5 rounded-lg font-semibold text-sm inline-flex items-center gap-2 whitespace-nowrap"
                        >
                          <span>{t.about.downloadCv}</span>
                          <ArrowUpRight className="w-4 h-4" />
                        </a>
                      </div>
                    </div>
                  </div>
                </div>
              </TiltSurface>
            </div>
          </section>

          <div className="gradient-divider max-w-[1160px] mx-auto" aria-hidden="true" />

          {/* SEL 3: MOTIVASI — Refined Editorial Typography */}
          <section
            id="motivasi"
            aria-labelledby="heading-motivasi"
            className="py-16 sm:py-24 scroll-mt-16"
          >
            <div className="max-w-[1160px] mx-auto px-5 sm:px-8 reveal-block">
              <TiltSurface
                motionPaused={motionPaused}
                intensity={1.6}
                className="rounded-2xl p-7 sm:p-10 mb-6"
              >
                <p className="text-xs font-medium text-[var(--text-muted)] mb-3">
                  {t.motivation.title}
                </p>
                <h2 id="heading-motivasi" className="sr-only">
                  {t.motivation.title}
                </h2>
                <blockquote className="font-sans text-lg sm:text-xl lg:text-[1.42rem] font-normal tracking-[-0.01em] leading-[1.72] text-[var(--text-primary)] max-w-[56ch]">
                  “{t.motivation.statement}”
                </blockquote>
              </TiltSurface>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-5 items-stretch">
                {t.motivation.principles.map((p) => (
                  <TiltSurface
                    key={p.title}
                    motionPaused={motionPaused}
                    intensity={3.5}
                    className="rounded-2xl p-6 h-full"
                  >
                    <div>
                      <h3 className="text-lg font-semibold text-[var(--text-primary)] mb-2">
                        {p.title}
                      </h3>
                      <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
                        {p.body}
                      </p>
                    </div>
                  </TiltSurface>
                ))}
              </div>
            </div>
          </section>

          <div className="gradient-divider max-w-[1160px] mx-auto" aria-hidden="true" />

          {/* SEL 4: SPESIALISASI — 3-Column Geometric Matrix */}
          <section
            id="spesialisasi"
            aria-labelledby="heading-spesialisasi"
            className="py-20 sm:py-28 scroll-mt-16"
          >
            <div className="max-w-[1160px] mx-auto px-5 sm:px-8 reveal-block">
              <div className="max-w-2xl mb-12">
                <h2
                  id="heading-spesialisasi"
                  className="text-3xl sm:text-4xl font-bold tracking-tight text-[var(--text-primary)]"
                >
                  {t.specialization.title}
                </h2>
                <p className="mt-3 text-base leading-relaxed text-[var(--text-secondary)]">
                  {t.specialization.intro}
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-5 items-stretch">
                {t.specialization.items.map((item, idx) => (
                  <TiltSurface
                    key={item.field}
                    motionPaused={motionPaused}
                    intensity={4}
                    className="rounded-2xl p-6 sm:p-7 h-full"
                  >
                    <div>
                      <SpecializationGlyph index={idx} />
                      <p className="text-xs font-medium text-[var(--text-muted)] mb-2">
                        {item.tier}
                      </p>
                      <h3 className="text-xl font-bold tracking-tight text-[var(--text-primary)] mb-3">
                        {item.field}
                      </h3>
                      <p className="text-sm sm:text-[15px] leading-relaxed text-[var(--text-secondary)]">
                        {item.proof}
                      </p>
                    </div>
                    <div className="mt-6 pt-4 border-t border-[var(--border-subtle)]">
                      <button
                        type="button"
                        onClick={() => handleJumpToCategory(item.targetCategory)}
                        className="text-sm font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5 hover:underline underline-offset-4 cursor-pointer whitespace-nowrap"
                      >
                        <span>{t.specialization.viewRelated}</span>
                        <ArrowUpRight className="w-4 h-4" />
                      </button>
                    </div>
                  </TiltSurface>
                ))}
              </div>
            </div>
          </section>

          <div className="gradient-divider max-w-[1160px] mx-auto" aria-hidden="true" />

          {/* SEL 5: TECH STACK (3 depth-parallax strata) */}
          <TechStackSection language={language} motionPaused={motionPaused} />

          <div className="gradient-divider max-w-[1160px] mx-auto" aria-hidden="true" />

          {/* SEL 6: PORTOFOLIO */}
          <section
            id="portofolio"
            aria-labelledby="heading-portofolio"
            className="py-20 sm:py-28 scroll-mt-16"
          >
            <div className="max-w-[1160px] mx-auto px-5 sm:px-8 reveal-block">
              <div className="relative z-20 flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
                <div className="max-w-xl">
                  <h2
                    id="heading-portofolio"
                    className="text-3xl sm:text-4xl font-bold tracking-tight text-[var(--text-primary)]"
                  >
                    {t.portfolio.title}
                  </h2>
                  <p className="mt-3 text-base leading-relaxed text-[var(--text-secondary)]">
                    {t.portfolio.intro}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={refreshGithubRepos}
                    disabled={githubSyncing}
                    aria-label={
                      language === 'id'
                        ? 'Sinkronkan ulang repositori GitHub'
                        : 'Refresh GitHub repositories'
                    }
                    className="h-10 px-3.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)]/70 hover:bg-[var(--bg-surface-subtle)] hover:border-[var(--border-strong)] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] inline-flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-65 whitespace-nowrap"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 text-[#1B5563] dark:text-[#64DBE2] ${githubSyncing ? 'animate-spin' : ''}`} />
                    <span>
                      {githubSyncing
                        ? language === 'id'
                          ? 'Menyinkronkan...'
                          : 'Syncing...'
                        : githubSyncError
                          ? language === 'id'
                            ? 'Coba sinkronkan lagi'
                            : 'Retry sync'
                          : language === 'id'
                            ? `${repoCount} repo ${githubSource === 'live' ? 'live' : 'lokal'}`
                            : `${repoCount} repos ${githubSource === 'live' ? 'live' : 'cached'}`}
                    </span>
                  </button>

                  <CategoryDropdown
                    language={language}
                    value={categoryFilter}
                    projects={projects}
                    onChange={setCategoryFilter}
                  />
                </div>
              </div>

              {filteredProjects.length === 0 ? (
                <p className="text-sm text-[var(--text-muted)] py-12 text-center">
                  {t.portfolio.emptyState}
                </p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
                  {filteredProjects.map((project) => (
                    <ProjectCard
                      key={project.id}
                      project={project}
                      language={language}
                      motionPaused={motionPaused}
                      onOpenCaseStudy={setSelectedProject}
                    />
                  ))}
                </div>
              )}
            </div>
          </section>

          <div className="gradient-divider max-w-[1160px] mx-auto" aria-hidden="true" />

          {/* SEL 7: PERJALANAN — Modern Editorial Split-Rail Timeline */}
          <section
            id="perjalanan"
            aria-labelledby="heading-perjalanan"
            className="py-20 sm:py-28 scroll-mt-16"
          >
            <div className="max-w-[960px] mx-auto px-5 sm:px-8 reveal-block">
              <div className="max-w-2xl mb-12 sm:mb-14">
                <h2
                  id="heading-perjalanan"
                  className="text-3xl sm:text-4xl font-bold tracking-tight text-[var(--text-primary)]"
                >
                  {t.journey.title}
                </h2>
                <p className="mt-3 text-base leading-relaxed text-[var(--text-secondary)]">
                  {t.journey.intro}
                </p>
              </div>

              <ol ref={timelineListRef} className="relative">
                {/* Base & scroll-drawn continuous rail measured strictly from first dot center to last dot center */}
                {railMetrics && railMetrics.height > 0 && (
                  <>
                    <div
                      aria-hidden="true"
                      style={{
                        left: `${railMetrics.x}px`,
                        top: `${railMetrics.top}px`,
                        height: `${railMetrics.height}px`,
                      }}
                      className="pointer-events-none absolute -translate-x-1/2 w-[1.5px] rounded-full bg-[var(--border-subtle)]"
                    />
                    <div
                      aria-hidden="true"
                      style={{
                        left: `${railMetrics.x}px`,
                        top: `${railMetrics.top}px`,
                        height: `${railMetrics.height}px`,
                        transform: `translateX(-50%) scaleY(${timelineProgress.toFixed(4)})`,
                        transformOrigin: 'top center',
                      }}
                      className="pointer-events-none absolute w-[2px] rounded-full timeline-gradient will-change-transform"
                    />
                  </>
                )}

                {t.journey.entries.map((entry, idx) => {
                  const totalIntervals = Math.max(t.journey.entries.length - 1, 1);
                  const threshold = idx / totalIntervals;
                  const isReached = motionPaused || timelineProgress >= threshold - 0.015;
                  const isLast = idx === t.journey.entries.length - 1;

                  return (
                    <li
                      key={`${entry.period}-${idx}`}
                      className={`relative grid grid-cols-[24px_minmax(0,1fr)] md:grid-cols-[164px_32px_minmax(0,1fr)] gap-x-4 md:gap-x-6 items-start ${
                        isLast ? '' : 'pb-6 sm:pb-8'
                      }`}
                    >
                      {/* Desktop left period & type rail */}
                      <div className="hidden md:flex flex-col items-end pt-5 text-right select-none">
                        <span
                          className={`text-sm font-semibold tabular-nums tracking-tight transition-colors duration-300 ${
                            isReached
                              ? 'text-[#1B5563] dark:text-[#64DBE2]'
                              : 'text-[var(--text-primary)]'
                          }`}
                        >
                          {entry.period}
                        </span>
                        <span className="mt-0.5 text-xs text-[var(--text-muted)]">
                          {entry.type}
                        </span>
                      </div>

                      {/* Center beacon node precisely centered in dedicated rail column */}
                      <div className="relative flex justify-center pt-[22px] z-10">
                        <span
                          ref={(el) => {
                            dotRefs.current[idx] = el;
                          }}
                          aria-hidden="true"
                          className={`w-5 h-5 rounded-full flex items-center justify-center bg-[var(--bg-canvas)] transition-all duration-300 ${
                            isReached
                              ? 'ring-2 ring-[#1B5563]/35 dark:ring-[#64DBE2]/40 shadow-[0_0_14px_rgba(27,85,99,0.18)] dark:shadow-[0_0_14px_rgba(100,219,226,0.28)]'
                              : 'ring-1 ring-[var(--border-strong)]'
                          }`}
                        >
                          <span
                            className={`w-2.5 h-2.5 rounded-full transition-all duration-300 ${
                              isReached
                                ? 'bg-[#1B5563] dark:bg-[#64DBE2] scale-100'
                                : 'bg-[var(--text-muted)]/55 scale-75'
                            }`}
                          />
                        </span>
                      </div>

                      {/* Right editorial content card */}
                      <div className="min-w-0">
                        <TiltSurface
                          motionPaused={motionPaused}
                          intensity={2.2}
                          className={`rounded-2xl p-5 sm:p-6 transition-colors duration-300 ${
                            isReached
                              ? 'border-[#1B5563]/28 dark:border-[#64DBE2]/28'
                              : ''
                          }`}
                        >
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mb-1.5 md:hidden text-xs">
                            <span
                              className={`font-semibold tabular-nums ${
                                isReached
                                  ? 'text-[#1B5563] dark:text-[#64DBE2]'
                                  : 'text-[var(--text-primary)]'
                              }`}
                            >
                              {entry.period}
                            </span>
                            <span aria-hidden="true" className="text-[var(--text-muted)]">·</span>
                            <span className="text-[var(--text-muted)]">{entry.type}</span>
                          </div>
                          <h3 className="text-lg sm:text-[1.15rem] font-bold tracking-tight text-[var(--text-primary)]">
                            {entry.title}
                          </h3>
                          <p className="mt-1.5 text-sm sm:text-[15px] leading-relaxed text-[var(--text-secondary)] max-w-[60ch]">
                            {entry.detail}
                          </p>
                        </TiltSurface>
                      </div>
                    </li>
                  );
                })}
              </ol>

              <p className="mt-10 md:pl-[244px] text-xs text-[var(--text-muted)]">
                {t.journey.honestyNote}
              </p>
            </div>
          </section>

          <div className="gradient-divider max-w-[1160px] mx-auto" aria-hidden="true" />

          {/* SEL 8: KONTAK — Split Holographic Communication Deck */}
          <section
            id="kontak"
            aria-labelledby="heading-kontak"
            className="py-20 sm:py-28 scroll-mt-16"
          >
            <div className="max-w-[1160px] mx-auto px-5 sm:px-8 reveal-block">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
                <div className="lg:col-span-5">
                  <TiltSurface
                    motionPaused={motionPaused}
                    intensity={2.5}
                    className="rounded-2xl p-6 sm:p-8 h-full"
                  >
                    <div>
                      <h2
                        id="heading-kontak"
                        className="text-3xl sm:text-4xl font-bold tracking-tight text-[var(--text-primary)]"
                      >
                        {t.contact.title}
                      </h2>
                      <p className="mt-4 text-base leading-relaxed text-[var(--text-secondary)]">
                        {t.contact.intro}
                      </p>
                    </div>

                    <div className="mt-8 pt-6 border-t hairline-divider space-y-3">
                      <p className="text-xs font-medium text-[var(--text-muted)] mb-2">
                        {t.contact.directLinksTitle}
                      </p>
                      <a
                        href="https://github.com/radelarvino"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-h-[44px] flex items-center justify-between px-4 rounded-lg border border-[var(--border-subtle)] hover:border-[var(--border-strong)] bg-[var(--bg-canvas)]/40 text-sm font-medium text-[var(--text-primary)] transition-colors"
                      >
                        <span className="inline-flex items-center gap-2.5">
                          <Github className="w-4 h-4" />
                          <span>{t.contact.githubLabel}</span>
                        </span>
                        <ArrowUpRight className="w-4 h-4 text-[var(--text-muted)]" />
                      </a>
                      <a
                        href="/api/cv"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-h-[44px] flex items-center justify-between px-4 rounded-lg border border-[var(--border-subtle)] hover:border-[var(--border-strong)] bg-[var(--bg-canvas)]/45 text-sm font-medium text-[var(--text-primary)] transition-colors"
                      >
                        <span>{t.contact.cvLabel}</span>
                        <ArrowUpRight className="w-4 h-4 text-[var(--text-muted)]" />
                      </a>
                      <button
                        type="button"
                        onClick={() => setJarvisOpen(true)}
                        className="w-full min-h-[44px] flex items-center justify-between px-4 rounded-lg border border-[var(--border-subtle)] hover:border-[var(--border-strong)] bg-[var(--bg-canvas)]/40 text-sm font-medium text-[var(--text-primary)] transition-colors cursor-pointer"
                      >
                        <span className="inline-flex items-center gap-2.5">
                          <MessageSquare className="w-4 h-4" />
                          <span>
                            {language === 'id'
                              ? 'Tanya J.A.R.V.I.S. sekarang'
                              : 'Ask J.A.R.V.I.S. now'}
                          </span>
                        </span>
                        <ArrowUpRight className="w-4 h-4 text-[var(--text-muted)]" />
                      </button>
                      <p className="text-xs text-[var(--text-muted)] pt-2 leading-relaxed">
                        {t.contact.pendingLinksNote}
                      </p>
                    </div>
                  </TiltSurface>
                </div>

                <div className="lg:col-span-7">
                  <TiltSurface
                    motionPaused={motionPaused}
                    intensity={1.6}
                    className="rounded-2xl p-6 sm:p-8 h-full"
                  >
                    <ContactForm language={language} draftMessage={contactDraft} />
                  </TiltSurface>
                </div>
              </div>
            </div>
          </section>
          </div>
        </main>

        <footer
          className={`py-8 transition-opacity duration-700 ease-out delay-500 ${
            introPhase === 'core' ? 'opacity-0 pointer-events-none' : 'opacity-100'
          }`}
        >
          <div className="gradient-divider max-w-[1160px] mx-auto mb-8" aria-hidden="true" />
          <div className="max-w-[1160px] mx-auto px-5 sm:px-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[var(--text-muted)] pr-28 sm:pr-36">
            <p>{t.footer.rights}</p>
            <button
              type="button"
              onClick={() => handleNavigate('beranda', 1)}
              className="inline-flex items-center gap-1.5 font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer min-h-[36px]"
            >
              <span>{t.footer.backToTop}</span>
              <ArrowUp className="w-3.5 h-3.5" />
            </button>
          </div>
        </footer>

        <ProjectModal
          project={selectedProject}
          language={language}
          onClose={() => setSelectedProject(null)}
        />

        <div
          className={`transition-opacity duration-700 ease-out delay-500 ${
            introPhase === 'core' ? 'opacity-0 pointer-events-none' : 'opacity-100'
          }`}
        >
          <JarvisAssistant
          language={language}
          motionPaused={motionPaused}
          isOpen={jarvisOpen}
          onToggleOpen={setJarvisOpen}
          onNavigate={handleNavigate}
          onFilterProjects={(cat) => setCategoryFilter(cat)}
          onOpenProjectById={(projectId) => {
            const found = projects.find((p) => p.id === projectId);
            if (found) setSelectedProject(found);
          }}
          onCloseProjectModal={() => setSelectedProject(null)}
          onSetTheme={(next) => setTheme(next)}
          onSetMotionPaused={(paused) => {
            setMotionPaused(paused);
            try {
              localStorage.setItem('radel_motion_paused', String(paused));
            } catch {}
          }}
          onSetLanguage={(next) => setLanguage(next)}
          onHighlightCell={(cell) => {
            setHoveredCell(cell);
            window.setTimeout(() => {
              setHoveredCell((curr) => (curr === cell ? null : curr));
            }, 4500);
          }}
          onPrefillContact={(draftText) => {
            setContactDraft({ id: Date.now(), text: draftText });
          }}
        />
        </div>
      </div>
    </div>
  );
}
