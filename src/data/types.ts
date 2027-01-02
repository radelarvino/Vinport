export type Language = 'id' | 'en';
export type ThemeMode = 'dark' | 'light';
export type ProjectCategory = 'all' | 'front-end' | 'ui-ux' | 'full-stack';

export interface LocalizedText {
  id: string;
  en: string;
}

export interface LocalizedList {
  id: string[];
  en: string[];
}

export interface ProjectCaseStudy {
  problem: LocalizedText;
  designProcess: LocalizedText;
  technicalChallenges: LocalizedText;
  solution: LocalizedText;
  result: LocalizedText;
}

export interface ProjectItem {
  id: string;
  category: Exclude<ProjectCategory, 'all'>;
  featured: boolean;
  year: string;
  title: LocalizedText;
  problem: LocalizedText;
  role: LocalizedText;
  status: LocalizedText;
  teamNote: LocalizedText;
  highlights: LocalizedList;
  tech: string[];
  urlDemo: string | null;
  urlCode: string | null;
  githubStars?: number;
  githubUpdatedAt?: string;
  isPrivate?: boolean;
  githubSynced?: boolean;
  caseStudy: ProjectCaseStudy;
}

export interface SectionDefinition {
  cell: number;
  id: string;
  label: LocalizedText;
  shortLabel: LocalizedText;
}
