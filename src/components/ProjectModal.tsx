import { useEffect, useRef } from 'react';
import { ExternalLink, X } from 'lucide-react';
import { Language, ProjectItem } from '../data/types';
import { COPY } from '../data/translations';
import { ProjectVisual } from './ProjectVisual';

interface ProjectModalProps {
  project: ProjectItem | null;
  language: Language;
  onClose: () => void;
}

function isSafeExternalUrl(url: string | null): url is string {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function ProjectModal({ project, language, onClose }: ProjectModalProps) {
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const t = COPY[language].portfolio;

  useEffect(() => {
    if (!project) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeButtonRef.current?.focus();

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKey);
    };
  }, [project, onClose]);

  if (!project) return null;

  const validDemo = isSafeExternalUrl(project.urlDemo);
  const validCode = isSafeExternalUrl(project.urlCode);

  const sections = [
    { label: t.modal.problem, body: project.caseStudy.problem[language] },
    { label: t.modal.designProcess, body: project.caseStudy.designProcess[language] },
    { label: t.modal.technicalChallenges, body: project.caseStudy.technicalChallenges[language] },
    { label: t.modal.solution, body: project.caseStudy.solution[language] },
    { label: t.modal.result, body: project.caseStudy.result[language] },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-[#060914]/80 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="case-study-title"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-[780px] max-h-[88vh] overflow-y-auto rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-6 sm:p-9 text-[var(--text-primary)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 mb-6">
          <div>
            <p className="text-xs font-medium text-[var(--text-muted)] mb-2 tabular-nums">
              {project.year} · {project.status[language]}
            </p>
            <h2
              id="case-study-title"
              className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text-primary)]"
            >
              {project.title[language]}
            </h2>
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            aria-label={t.modal.close}
            className="w-11 h-11 rounded-lg border border-[var(--border-subtle)] flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <ProjectVisual projectId={project.id} featured />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 py-5 mt-5 border-t border-b border-[var(--border-subtle)] text-sm">
          <div>
            <p className="text-xs font-medium text-[var(--text-muted)] mb-1">{t.roleLabel}</p>
            <p className="text-[var(--text-primary)] font-medium">{project.role[language]}</p>
          </div>
          <div>
            <p className="text-xs font-medium text-[var(--text-muted)] mb-1">{t.modal.stack}</p>
            <p className="text-[var(--text-primary)]">{project.tech.join(' · ')}</p>
          </div>
        </div>

        <div className="mt-6 space-y-5">
          {sections.map((section, idx) => (
            <div key={section.label} className={idx > 0 ? 'pt-5 border-t border-[var(--border-subtle)]' : ''}>
              <h3 className="text-sm font-semibold text-[var(--text-primary)] mb-1.5">
                {section.label}
              </h3>
              <p className="text-sm sm:text-[15px] leading-relaxed text-[var(--text-secondary)] max-w-[68ch]">
                {section.body}
              </p>
            </div>
          ))}
        </div>

        <div className="mt-6 pt-5 border-t border-[var(--border-subtle)]">
          <h3 className="text-sm font-semibold text-[var(--text-primary)] mb-2">
            {t.modal.highlights}
          </h3>
          <p className="text-sm text-[var(--text-secondary)]">
            {project.highlights[language].join(' · ')}
          </p>
          <p className="text-xs text-[var(--text-muted)] mt-3">{project.teamNote[language]}</p>
        </div>

        {(validDemo || validCode) && (
          <div className="mt-7 pt-5 border-t border-[var(--border-subtle)] flex flex-wrap gap-3">
            {validDemo && (
              <a
                href={project.urlDemo!}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-primary-gradient min-h-[44px] px-5 rounded-lg font-semibold text-sm inline-flex items-center gap-2 whitespace-nowrap"
              >
                <span>{t.demoButton}</span>
                <ExternalLink className="w-4 h-4" />
              </a>
            )}
            {validCode && (
              <a
                href={project.urlCode!}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[44px] px-5 rounded-lg border border-[var(--border-strong)] text-[var(--text-primary)] hover:bg-[var(--bg-surface-subtle)] font-semibold text-sm inline-flex items-center gap-2 transition-colors whitespace-nowrap"
              >
                <span>{t.codeButton}</span>
                <ExternalLink className="w-4 h-4" />
              </a>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
