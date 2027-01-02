import { useCallback, useEffect, useState } from 'react';
import githubFallbackData from '../data/github-repos.json';
import { ProjectCategory, ProjectItem } from '../data/types';

export interface GithubRepoRecord {
  name: string;
  slug: string;
  htmlUrl: string;
  demoUrl: string | null;
  description: string | null;
  language: string | null;
  topics: string[];
  stars: number;
  forks: number;
  hasPages: boolean;
  isPrivate: boolean;
  isFork: boolean;
  updatedAt: string;
}

interface GithubApiResponse {
  ok?: boolean;
  username?: string;
  source?: 'live' | 'fallback';
  fetchedAt?: string;
  count?: number;
  repos?: GithubRepoRecord[];
}

function isSafeHttpUrl(url: string | null | undefined): url is string {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function inferCategory(repo: GithubRepoRecord): Exclude<ProjectCategory, 'all'> {
  const haystack = `${repo.name} ${repo.description || ''} ${repo.language || ''} ${repo.topics.join(' ')}`.toLowerCase();
  if (/figma|ui-ux|ui\/ux|design|prototype/.test(haystack)) {
    return 'ui-ux';
  }
  if (/python|flask|django|php|sql|prisma|supabase|postgres|mysql|sqlite|api|server|fullstack|full-stack/.test(haystack)) {
    return 'full-stack';
  }
  return 'front-end';
}

function formatRepoTitle(name: string): string {
  return name
    .replace(/[-_]+/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

function buildDynamicProjectFromRepo(repo: GithubRepoRecord): ProjectItem {
  const category = inferCategory(repo);
  const year = /^\d{4}/.test(repo.updatedAt) ? repo.updatedAt.slice(0, 4) : '2026';
  const title = formatRepoTitle(repo.name);
  const descId =
    repo.description ||
    `Repositori GitHub ${repo.name}${repo.language ? ` berbasis ${repo.language}` : ''}.`;
  const descEn =
    repo.description ||
    `GitHub repository ${repo.name}${repo.language ? ` built with ${repo.language}` : ''}.`;
  const techList = [
    ...(repo.language ? [repo.language] : []),
    ...repo.topics.slice(0, 4),
  ];

  return {
    id: repo.slug,
    category,
    featured: false,
    year,
    title: { id: title, en: title },
    problem: { id: descId, en: descEn },
    role: {
      id: `Repositori GitHub · radelarvino/${repo.name}`,
      en: `GitHub repository · radelarvino/${repo.name}`,
    },
    status: {
      id: repo.demoUrl
        ? 'Rilis · demo & kode tersedia'
        : repo.isPrivate
          ? 'Repositori privat terhubung'
          : 'Repositori publik tersedia',
      en: repo.demoUrl
        ? 'Live · demo & source available'
        : repo.isPrivate
          ? 'Connected private repository'
          : 'Public repository available',
    },
    teamNote: {
      id: `Ditambahkan otomatis melalui GitHub API (${repo.isPrivate ? 'privat' : 'publik'}).`,
      en: `Automatically synced via GitHub API (${repo.isPrivate ? 'private' : 'public'}).`,
    },
    highlights: {
      id: [
        repo.language ? `Bahasa utama: ${repo.language}` : 'Kode sumber GitHub',
        repo.demoUrl ? 'Demo publik aktif' : 'Kode sumber siap ditinjau',
        'Tersinkronisasi otomatis via API',
      ],
      en: [
        repo.language ? `Primary language: ${repo.language}` : 'GitHub source code',
        repo.demoUrl ? 'Live public demo active' : 'Source ready to inspect',
        'Auto-synced via GitHub API',
      ],
    },
    tech: techList.length > 0 ? techList : ['GitHub'],
    urlDemo: isSafeHttpUrl(repo.demoUrl) ? repo.demoUrl : null,
    urlCode: isSafeHttpUrl(repo.htmlUrl) ? repo.htmlUrl : null,
    githubStars: repo.stars,
    githubUpdatedAt: repo.updatedAt,
    isPrivate: repo.isPrivate,
    githubSynced: true,
    caseStudy: {
      problem: { id: descId, en: descEn },
      designProcess: {
        id: 'Data repositori ini diambil langsung dari GitHub API dan diselaraskan dengan kategori portofolio.',
        en: 'Repository metadata is pulled directly from the GitHub API and matched to portfolio categories.',
      },
      technicalChallenges: {
        id: 'Menjaga metadata, status demo, dan tautan repositori tetap mutakhir tanpa pembaruan manual.',
        en: 'Keeping metadata, demo status, and repository links current without manual edits.',
      },
      solution: {
        id: 'Menggunakan endpoint proxy backend ber-cache dengan validasi URL ketat sebelum ditampilkan ke pengunjung.',
        en: 'Uses a cached backend proxy endpoint with strict URL validation before rendering to visitors.',
      },
      result: {
        id: 'Tombol Demo dan Lihat kode langsung terhubung ke repositori terbaru di GitHub.',
        en: 'Demo and View code buttons link straight to the latest GitHub repository.',
      },
    },
  };
}

function getBundledFallbackRepos(): GithubRepoRecord[] {
  return (githubFallbackData as Array<Record<string, unknown>>).map((item) => {
    const name = typeof item.name === 'string' ? item.name : '';
    const htmlUrl = typeof item.html_url === 'string' ? item.html_url : '';
    const demoUrl = typeof item.demo_url === 'string' ? item.demo_url : null;
    return {
      name,
      slug: name.toLowerCase(),
      htmlUrl,
      demoUrl,
      description: typeof item.description === 'string' ? item.description : null,
      language: typeof item.language === 'string' ? item.language : null,
      topics: Array.isArray(item.topics) ? (item.topics as string[]) : [],
      stars: typeof item.stars === 'number' ? item.stars : 0,
      forks: typeof item.forks === 'number' ? item.forks : 0,
      hasPages: Boolean(item.has_pages),
      isPrivate: false,
      isFork: false,
      updatedAt: typeof item.updated_at === 'string' ? item.updated_at : '',
    };
  });
}

function mergeProjectsWithRepos(baseProjects: ProjectItem[], repos: GithubRepoRecord[]): ProjectItem[] {
  const repoBySlug = new Map<string, GithubRepoRecord>();
  for (const repo of repos) {
    if (repo.slug) repoBySlug.set(repo.slug, repo);
  }

  const matchedSlugs = new Set<string>();
  const enriched = baseProjects.map((project) => {
    const slug = project.id.toLowerCase();
    const matched = repoBySlug.get(slug);
    if (!matched) return project;
    matchedSlugs.add(slug);

    const safeDemo = isSafeHttpUrl(matched.demoUrl) ? matched.demoUrl : project.urlDemo;
    const safeCode = isSafeHttpUrl(matched.htmlUrl) ? matched.htmlUrl : project.urlCode;

    return {
      ...project,
      urlDemo: safeDemo,
      urlCode: safeCode,
      githubStars: matched.stars,
      githubUpdatedAt: matched.updatedAt || project.githubUpdatedAt,
      isPrivate: matched.isPrivate,
      githubSynced: true,
    };
  });

  // Append any newly created GitHub repositories not yet curated in projects.json
  const extras = repos
    .filter((repo) => repo.slug && !matchedSlugs.has(repo.slug) && !repo.isFork)
    .map(buildDynamicProjectFromRepo);

  return [...enriched, ...extras];
}

export function useGithubRepos(baseProjects: ProjectItem[]) {
  const [repos, setRepos] = useState<GithubRepoRecord[]>(() => getBundledFallbackRepos());
  const [source, setSource] = useState<'live' | 'fallback'>('fallback');
  const [syncing, setSyncing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [syncError, setSyncError] = useState(false);

  const loadRepos = useCallback(async (forceRefresh = false, signal?: AbortSignal) => {
    setSyncing(true);
    setSyncError(false);
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 10_000);
    const onExternalAbort = () => controller.abort();
    signal?.addEventListener('abort', onExternalAbort);

    try {
      const endpoint = forceRefresh ? '/api/github-repos?refresh=1' : '/api/github-repos';
      const res = await fetch(endpoint, { signal: controller.signal });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as GithubApiResponse;
      if (!data.ok || !Array.isArray(data.repos)) {
        throw new Error('Invalid GitHub API response');
      }
      setRepos(data.repos);
      setSource(data.source === 'live' ? 'live' : 'fallback');
      setLastSyncedAt(data.fetchedAt || new Date().toISOString());
    } catch (err) {
      if (signal?.aborted) return;
      if (err instanceof Error && err.name === 'AbortError' && forceRefresh) {
        setSyncError(true);
      } else if (forceRefresh) {
        setSyncError(true);
      }
    } finally {
      window.clearTimeout(timeoutId);
      signal?.removeEventListener('abort', onExternalAbort);
      if (!signal?.aborted) {
        setSyncing(false);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void loadRepos(false, controller.signal);
    return () => controller.abort();
  }, [loadRepos]);

  const projects = mergeProjectsWithRepos(baseProjects, repos);

  return {
    projects,
    repoCount: repos.length,
    source,
    syncing,
    lastSyncedAt,
    syncError,
    refresh: () => void loadRepos(true),
  };
}
