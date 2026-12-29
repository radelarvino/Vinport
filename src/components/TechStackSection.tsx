import { useEffect, useRef, useState } from 'react';
import { Language } from '../data/types';
import { COPY } from '../data/translations';
import { TiltSurface } from './TiltSurface';

interface TechStackSectionProps {
  language: Language;
  motionPaused: boolean;
}

export function TechStackSection({ language, motionPaused }: TechStackSectionProps) {
  const t = COPY[language].techStack;
  const sectionRef = useRef<HTMLElement>(null);
  const [offsets, setOffsets] = useState({ scrollNorm: 0, mx: 0, my: 0 });

  useEffect(() => {
    if (motionPaused) {
      setOffsets({ scrollNorm: 0, mx: 0, my: 0 });
      return;
    }

    let rafId = 0;
    let latestScrollNorm = 0;
    let latestMx = 0;
    let latestMy = 0;

    const flush = () => {
      rafId = 0;
      setOffsets({ scrollNorm: latestScrollNorm, mx: latestMx, my: latestMy });
    };

    const schedule = () => {
      if (!rafId) rafId = requestAnimationFrame(flush);
    };

    const onScroll = () => {
      const el = sectionRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const vh = window.innerHeight || 800;
      const center = rect.top + rect.height / 2;
      latestScrollNorm = Math.max(-1, Math.min(1, (center - vh / 2) / vh));
      schedule();
    };

    const onPointerMove = (e: PointerEvent) => {
      latestMx = (e.clientX / Math.max(window.innerWidth, 1) - 0.5) * 2;
      latestMy = (e.clientY / Math.max(window.innerHeight, 1) - 0.5) * 2;
      schedule();
    };

    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('pointermove', onPointerMove, { passive: true });

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('pointermove', onPointerMove);
    };
  }, [motionPaused]);

  const depthFactors = [1, 0.55, 0.25];

  return (
    <section
      ref={sectionRef}
      id="tech-stack"
      aria-labelledby="heading-tech-stack"
      className="py-20 sm:py-28 scroll-mt-16"
    >
      <div className="max-w-[1160px] mx-auto px-5 sm:px-8">
        <div className="max-w-2xl mb-12 reveal-block">
          <h2
            id="heading-tech-stack"
            className="text-3xl sm:text-4xl font-bold tracking-tight text-[var(--text-primary)]"
          >
            {t.title}
          </h2>
          <p className="mt-3 text-base leading-relaxed text-[var(--text-secondary)]">
            {t.intro} {t.noPercentNote}
          </p>
        </div>

        {/* 3 spatial depth-parallax strata responding to scroll & cursor */}
        <div className="space-y-5">
          {t.layers.map((layer, layerIdx) => {
            const factor = motionPaused ? 0 : depthFactors[layerIdx] ?? 0.3;
            const ty = (offsets.scrollNorm * 14 * factor + offsets.my * 4 * factor).toFixed(2);
            const tx = (offsets.mx * 7 * factor).toFixed(2);
            return (
              <div
                key={layer.depth}
                style={
                  motionPaused
                    ? undefined
                    : { transform: `translate3d(${tx}px, ${ty}px, 0)` }
                }
                className="transition-transform duration-300 ease-out will-change-transform"
              >
                <TiltSurface
                  motionPaused={motionPaused}
                  intensity={2.4}
                  className="rounded-2xl p-6 sm:p-7"
                >
                  <p className="text-xs font-medium text-[var(--text-muted)] mb-5">{layer.depth}</p>
                  <div
                    className={`grid gap-6 ${
                      layer.categories.length > 1 ? 'grid-cols-1 md:grid-cols-2' : 'grid-cols-1'
                    }`}
                  >
                    {layer.categories.map((cat) => (
                      <div key={cat.name}>
                        <h3 className="text-lg font-semibold text-[var(--text-primary)] mb-2">
                          {cat.name}
                        </h3>
                        <p className="text-sm sm:text-base text-[var(--text-secondary)] leading-relaxed">
                          {cat.items.join(' · ')}
                        </p>
                      </div>
                    ))}
                  </div>
                </TiltSurface>
              </div>
            );
          })}
        </div>

        <div className="mt-8 pt-6 border-t hairline-divider flex flex-col sm:flex-row sm:items-baseline gap-2 sm:gap-6">
          <p className="text-sm font-semibold text-[var(--text-primary)] whitespace-nowrap">
            {t.exploringLabel}
          </p>
          <p className="text-sm text-[var(--text-secondary)]">
            {t.exploringItems.join(' · ')}
            <span className="text-[var(--text-muted)]"> — {t.exploringNote}</span>
          </p>
        </div>
      </div>
    </section>
  );
}
