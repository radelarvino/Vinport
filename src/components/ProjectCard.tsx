import { ArrowUpRight, Github, Globe } from 'lucide-react';
import { Language, ProjectItem } from '../data/types';
import { COPY } from '../data/translations';
import { ProjectVisual } from './ProjectVisual';
import { TiltSurface } from './TiltSurface';

interface ProjectCardProps {
  project: ProjectItem;
  language: Language;
  motionPaused: boolean;
  onOpenCaseStudy: (project: ProjectItem) => void;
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

export function ProjectCard({
  project,
  language,
  motionPaused,
  onOpenCaseStudy,
}: ProjectCardProps) {
  const t = COPY[language].portfolio;
  const validDemo = isSafeExternalUrl(project.urlDemo);
  const validCode = isSafeExternalUrl(project.urlCode);
  const caseStudyLabel = language === 'id' ? 'Studi kasus' : 'Case study';
  const codeLabel = language === 'id' ? 'Kode' : 'Code';

  return (
    <article className={project.featured ? 'md:col-span-2' : ''}>
      <TiltSurface
        motionPaused={motionPaused}
        intensity={project.featured ? 2.2 : 3.8}
        className="rounded-2xl p-5 sm:p-6 h-full"
      >
        <div>
          <button
            type="button"
            onClick={() => onOpenCaseStudy(project)}
            className="block w-full text-left cursor-pointer group focus-visible:outline-offset-4"
          >
            <ProjectVisual projectId={project.id} featured={project.featured} />

            <div className="mt-5">
              <p className="text-xs font-medium text-[var(--text-muted)] tabular-nums mb-2">
                {project.featured ? `${t.featuredLabel} · ` : ''}
                {project.year} · {project.status[language]}
                {project.githubSynced ? ` · GitHub API` : ''}
                {project.isPrivate ? (language === 'id' ? ' · Privat' : ' · Private') : ''}
              </p>
              <h3 className="text-xl sm:text-2xl font-bold tracking-tight text-[var(--text-primary)] group-hover:text-[#1B5563] dark:group-hover:text-[#64DBE2] transition-colors">
                {project.title[language]}
              </h3>
              <p className="mt-2.5 text-sm sm:text-[15px] leading-relaxed text-[var(--text-secondary)] max-w-[65ch]">
                {project.problem[language]}
              </p>
            </div>
          </button>

          <dl className="mt-4 pt-4 border-t border-[var(--border-subtle)] space-y-1.5 text-xs sm:text-sm">
            <div className="flex flex-wrap gap-x-2">
              <dt className="text-[var(--text-muted)] font-medium">{t.roleLabel}:</dt>
              <dd className="text-[var(--text-primary)]">{project.role[language]}</dd>
            </div>
            <div className="text-[var(--text-muted)]">{project.tech.join(' · ')}</div>
          </dl>
        </div>

        <div className="mt-5 pt-4 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-2.5">
          <button
            type="button"
            onClick={() => onOpenCaseStudy(project)}
            className="btn-primary-gradient h-10 px-4 rounded-lg font-semibold text-xs sm:text-sm inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <span>{caseStudyLabel}</span>
            <ArrowUpRight className="w-4 h-4" />
          </button>

          {(validDemo || validCode) && (
            <div className="flex items-center gap-2 shrink-0">
              {validDemo && (
                <a
                  href={project.urlDemo!}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`${t.demoButton}: ${project.title[language]}`}
                  className="h-10 px-3.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)]/70 hover:bg-[var(--bg-surface-subtle)] hover:border-[var(--border-strong)] text-[var(--text-primary)] font-medium text-xs sm:text-sm inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <Globe className="w-3.5 h-3.5 text-[#1B5563] dark:text-[#64DBE2]" />
                  <span>{t.demoButton}</span>
                </a>
              )}

              {validCode && (
                <a
                  href={project.urlCode!}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`${t.codeButton}: ${project.title[language]}`}
                  className="h-10 px-3.5 rounded-lg border border-[var(--border-subtle)] hover:bg-[var(--bg-surface-subtle)]/70 hover:border-[var(--border-strong)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] font-medium text-xs sm:text-sm inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <Github className="w-3.5 h-3.5" />
                  <span>{codeLabel}</span>
                </a>
              )}
            </div>
          )}
        </div>
      </TiltSurface>
    </article>
  );
}
