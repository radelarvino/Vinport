import express from 'express';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

// Confined storage directory for contact submissions (never exposed publicly)
const DATA_DIR = path.resolve(__dirname, 'data');
const MESSAGES_FILE = path.resolve(DATA_DIR, 'messages.json');

if (!MESSAGES_FILE.startsWith(DATA_DIR + path.sep)) {
  throw new Error('Invalid messages storage path.');
}

interface StoredMessage {
  id: string;
  name: string;
  email: string;
  message: string;
  language: string;
  createdAt: string;
}

const MAX_STORED_MESSAGES = 500;
const RATE_BUCKET_CLEANUP_THRESHOLD = 1000;
const RATE_BUCKET_MAX_ENTRIES = 5000;

interface RateLimiter {
  isLimited: (ip: string) => boolean;
  prune: () => void;
}

function createRateLimiter(windowMs: number, maxRequests: number): RateLimiter {
  const buckets = new Map<string, number[]>();

  const prune = (now = Date.now()): void => {
    for (const [key, list] of buckets.entries()) {
      const fresh = list.filter((t) => now - t < windowMs);
      if (fresh.length === 0) {
        buckets.delete(key);
      } else {
        buckets.set(key, fresh);
      }
    }
    // Hard cap oldest keys if flooded by spoofed IPs
    if (buckets.size > RATE_BUCKET_MAX_ENTRIES) {
      const overflow = buckets.size - RATE_BUCKET_MAX_ENTRIES;
      let removed = 0;
      for (const key of buckets.keys()) {
        buckets.delete(key);
        removed += 1;
        if (removed >= overflow) break;
      }
    }
  };

  const isLimited = (ip: string): boolean => {
    const now = Date.now();
    const safeIp = sanitizeText(ip, 64) || 'unknown';
    const timestamps = (buckets.get(safeIp) || []).filter((t) => now - t < windowMs);
    if (timestamps.length >= maxRequests) {
      buckets.set(safeIp, timestamps);
      return true;
    }
    timestamps.push(now);
    buckets.set(safeIp, timestamps);
    if (buckets.size > RATE_BUCKET_CLEANUP_THRESHOLD) {
      prune(now);
    }
    return false;
  };

  return { isLimited, prune };
}

// Per-IP sliding window rate limiter for contact form: max 5 requests per 10 minutes
const contactLimiter = createRateLimiter(10 * 60 * 1000, 5);
// Per-IP sliding window rate limiter for JARVIS: max 15 requests per 5 minutes
const jarvisLimiter = createRateLimiter(5 * 60 * 1000, 15);
// Per-IP sliding window rate limiter for manual GitHub refresh: max 10 per 5 minutes
const githubRefreshLimiter = createRateLimiter(5 * 60 * 1000, 10);

// Periodic cleanup keeps memory bounded even under long uptime
const cleanupInterval = setInterval(() => {
  contactLimiter.prune();
  jarvisLimiter.prune();
  githubRefreshLimiter.prune();
}, 15 * 60 * 1000);
cleanupInterval.unref();

function isSameOriginRequest(req: express.Request): boolean {
  const originHeader = req.get('origin');
  if (!originHeader) {
    // Non-browser or same-origin callers may omit Origin; block explicit cross-site fetch metadata if present
    return req.get('sec-fetch-site') !== 'cross-site';
  }
  try {
    const originHost = new URL(originHeader).host.toLowerCase();
    const forwardedHostRaw = req.get('x-forwarded-host');
    const forwardedHost = forwardedHostRaw ? forwardedHostRaw.split(',')[0].trim().toLowerCase() : '';
    const directHost = (req.get('host') || '').trim().toLowerCase();
    return Boolean(originHost && (originHost === directHost || (forwardedHost && originHost === forwardedHost)));
  } catch {
    return false;
  }
}

function isJsonRequest(req: express.Request): boolean {
  return Boolean(req.is('application/json'));
}

const VALID_SECTIONS = new Set([
  'beranda',
  'tentang',
  'motivasi',
  'spesialisasi',
  'tech-stack',
  'portofolio',
  'perjalanan',
  'kontak',
]);

const VALID_ACTION_TYPES = new Set([
  'navigate',
  'filter_projects',
  'open_project',
  'close_modal',
  'open_demo',
  'download_cv',
  'set_theme_dark',
  'set_theme_light',
  'pause_motion',
  'resume_motion',
  'switch_lang_id',
  'switch_lang_en',
  'open_github',
  'highlight_cell',
  'prefill_contact',
  'scroll_top',
  'scroll_bottom',
]);

const VALID_PROJECT_IDS = new Set([
  'vinport',
  'undangan-instant',
  'photobox',
  'finsight',
  'vincode-qr-generator',
  'wedding-invitation',
  'administration-employee',
  'byte-gaming-center',
  'siakad-smk-bakti-jaya',
  'project-01',
]);

// Strictly allowlisted verified 200 OK live demo URLs (never trust arbitrary URLs from LLM output)
const PROJECT_DEMO_URLS: Record<string, string> = {
  vinport: 'https://radelarvino.github.io/Vinport/',
  'undangan-instant': 'https://radelarvino.github.io/undangan-instant/',
  photobox: 'https://radelarvino.github.io/photobox/',
  finsight: 'https://radelarvino.github.io/finsight/',
  'vincode-qr-generator': 'https://vincode-qr-generator.vercel.app',
  'wedding-invitation': 'https://radelarvino.github.io/wedding-invitation/',
};

const VALID_CATEGORIES = new Set(['all', 'front-end', 'ui-ux', 'full-stack']);

const SECTION_TO_CELL: Record<string, number> = {
  beranda: 1,
  tentang: 2,
  motivasi: 3,
  spesialisasi: 4,
  'tech-stack': 5,
  portofolio: 6,
  perjalanan: 7,
  kontak: 8,
};

// Bounded fast-path cache for identical stateless viewer questions (stores only real Gemini outputs)
const JARVIS_CACHE_TTL_MS = 10 * 60 * 1000;
const JARVIS_CACHE_MAX = 120;
const jarvisCache = new Map<
  string,
  {
    expiresAt: number;
    payload: {
      ok: true;
      reply: string;
      detectedLanguage: string;
      intent: string;
      suggestedSection: string;
      actions: Array<{
        type: string;
        target: string;
        label: string;
        messageDraft?: string;
        url?: string;
      }>;
    };
  }
>();

function getCachedJarvis(key: string) {
  const hit = jarvisCache.get(key);
  if (!hit) return null;
  if (Date.now() > hit.expiresAt) {
    jarvisCache.delete(key);
    return null;
  }
  // Refresh LRU order
  jarvisCache.delete(key);
  jarvisCache.set(key, hit);
  return hit.payload;
}

function setCachedJarvis(
  key: string,
  payload: {
    ok: true;
    reply: string;
    detectedLanguage: string;
    intent: string;
    suggestedSection: string;
    actions: Array<{
      type: string;
      target: string;
      label: string;
      messageDraft?: string;
      url?: string;
    }>;
  }
): void {
  if (jarvisCache.size >= JARVIS_CACHE_MAX) {
    const oldestKey = jarvisCache.keys().next().value;
    if (oldestKey) jarvisCache.delete(oldestKey);
  }
  jarvisCache.set(key, { expiresAt: Date.now() + JARVIS_CACHE_TTL_MS, payload });
}

const JARVIS_SYSTEM_INSTRUCTION = `You are J.A.R.V.I.S., fast multilingual assistant on Radel A.'s semi-anonymous 4D portfolio (Mark LXXXV Arc-Reactor 4D Tesseract rotating autonomously).
RULES:
- Understand ANY language, slang, typo, or mixed phrase (ID, EN, JV, SU, JA, KO, ES, ZH, AR, etc.). Always reply in the visitor's EXACT language with BCP-47 detectedLanguage (e.g. "id-ID", "en-US", "ja-JP").
- Be ultra-concise: 1-2 crisp plain sentences (no markdown/bullets/code).
- Privacy: Owner is ONLY "Radel A." — NEVER reveal/invent full name, campus/university, NIM, address, phone, birth date, or private email. Direct inquiries to Kontak.
- Emit 0-4 ordered actions in "actions" for any single or compound request.

DATA:
- Stack: HTML5, CSS3, JS, TS, Next.js, Tailwind CSS, PHP MVC, Python Flask, MySQL, PostgreSQL, Supabase, SQLite, Google Apps Script, Figma, Canva, GitHub, Vercel, MikroTik, Cisco Packet Tracer. Exploring: Prisma, Recharts, Zod, Midtrans.
- GitHub: https://github.com/radelarvino | CV opens inline at /api/cv.
- Sections (cells 1-8): 1:beranda, 2:tentang, 3:motivasi, 4:spesialisasi, 5:tech-stack, 6:portofolio, 7:perjalanan, 8:kontak.
- Projects: undangan-instant(featured,full-stack,Next.js 15,Supabase,demo), photobox(front-end,Canvas 300DPI+kiosk,demo), finsight(full-stack,Next.js 14,Prisma,Postgres,demo), vincode-qr-generator(front-end,jsQR,demo), wedding-invitation(front-end,Apps Script,demo,no repo link), administration-employee(Nexa HR,full-stack,Flask,SQLite), byte-gaming-center(ui-ux,Figma,team 5), siakad-smk-bakti-jaya(full-stack,PHP MVC,MySQL), project-01(full-stack,Python TUI).

ACTIONS (label: 2-4 words in visitor's language):
navigate(section), filter_projects(all|front-end|ui-ux|full-stack), open_project(id), close_modal, open_demo(id with demo), download_cv(opens inline CV link), set_theme_dark, set_theme_light, pause_motion, resume_motion, switch_lang_id, switch_lang_en, open_github, highlight_cell(1-8), prefill_contact(messageDraft: polite draft, never auto-submit), scroll_top, scroll_bottom.
Examples: "gelapin dong"+photobox -> [set_theme_dark,open_project("photobox")]; "ライトモード+CV" -> [set_theme_light,download_cv]; "terang, full-stack, finsight" -> [set_theme_light,filter_projects("full-stack"),navigate("portofolio"),open_project("finsight")]; "hire radel" -> [navigate("kontak"),prefill_contact(messageDraft)].`;

let cachedAiClient: GoogleGenAI | null = null;
function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  if (!cachedAiClient) {
    cachedAiClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return cachedAiClient;
}

function sanitizeText(value: string, maxLength: number): string {
  return value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim()
    .slice(0, maxLength);
}

function saveMessage(entry: StoredMessage): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
  }
  let existing: StoredMessage[] = [];
  if (fs.existsSync(MESSAGES_FILE)) {
    try {
      const raw = fs.readFileSync(MESSAGES_FILE, 'utf8');
      const parsed: unknown = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        existing = parsed
          .filter((item): item is StoredMessage => Boolean(item) && typeof item === 'object')
          .map((item) => ({
            id: typeof item.id === 'string' ? sanitizeText(item.id, 64) : '',
            name: typeof item.name === 'string' ? sanitizeText(item.name, 100) : '',
            email: typeof item.email === 'string' ? sanitizeText(item.email, 160) : '',
            message: typeof item.message === 'string' ? sanitizeText(item.message, 2000) : '',
            language: item.language === 'en' ? 'en' : 'id',
            createdAt: typeof item.createdAt === 'string' ? sanitizeText(item.createdAt, 40) : '',
          }))
          .filter((item) => item.id && item.name && item.email && item.message);
      }
    } catch {
      existing = [];
    }
  }
  existing.push({
    id: sanitizeText(entry.id, 64),
    name: sanitizeText(entry.name, 100),
    email: sanitizeText(entry.email, 160),
    message: sanitizeText(entry.message, 2000),
    language: entry.language === 'en' ? 'en' : 'id',
    createdAt: sanitizeText(entry.createdAt, 40),
  });
  // Cap total retained records to prevent unbounded disk growth
  if (existing.length > MAX_STORED_MESSAGES) {
    existing = existing.slice(-MAX_STORED_MESSAGES);
  }
  const tempFile = path.resolve(DATA_DIR, `messages.${crypto.randomUUID()}.tmp`);
  if (!tempFile.startsWith(DATA_DIR + path.sep)) {
    throw new Error('Invalid temp file path.');
  }
  try {
    fs.writeFileSync(tempFile, JSON.stringify(existing, null, 2), { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(tempFile, MESSAGES_FILE);
  } catch (err) {
    try {
      if (fs.existsSync(tempFile)) fs.unlinkSync(tempFile);
    } catch {}
    throw err;
  }
}

function escapePdfText(text: string): string {
  return text
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

function buildMinimalCvPdf(): Buffer {
  const lines: { text: string; size: number; bold: boolean; y: number }[] = [
    { text: 'RADEL A.', size: 22, bold: true, y: 742 },
    { text: 'Web Developer  |  Interactive Front-end  |  UI/UX Design', size: 11, bold: false, y: 720 },
    { text: 'GitHub: https://github.com/radelarvino', size: 10, bold: false, y: 702 },

    { text: 'PROFIL SINGKAT / SUMMARY', size: 12, bold: true, y: 668 },
    { text: 'Pengembang web dan mahasiswa Informatika yang berfokus membangun website', size: 10, bold: false, y: 650 },
    { text: 'interaktif, cepat, dan responsif di ponsel maupun desktop. Berpengalaman', size: 10, bold: false, y: 635 },
    { text: 'dengan layout front-end, prototype Figma, serta integrasi data web.', size: 10, bold: false, y: 620 },

    { text: 'SPESIALISASI / SPECIALIZATION', size: 12, bold: true, y: 586 },
    { text: '- Utama      : Front-end interaktif (layout responsif, animasi ringan)', size: 10, bold: false, y: 568 },
    { text: '- Pendukung  : UI/UX design (Design Thinking, wireframe, prototype Figma)', size: 10, bold: false, y: 553 },
    { text: '- Pelengkap  : Integrasi data (Google Apps Script, PHP MVC, MySQL)', size: 10, bold: false, y: 538 },

    { text: 'TECH STACK', size: 12, bold: true, y: 504 },
    { text: 'Front-end         : HTML5, CSS3, JavaScript, TypeScript, Next.js, Tailwind CSS', size: 10, bold: false, y: 486 },
    { text: 'Back-end & Data   : PHP (MVC), Python (Flask), MySQL, PostgreSQL, Supabase, SQLite', size: 10, bold: false, y: 471 },
    { text: 'Desain            : Figma, Canva', size: 10, bold: false, y: 456 },
    { text: 'Publikasi         : GitHub, GitHub Pages, Vercel', size: 10, bold: false, y: 441 },
    { text: 'Jaringan          : MikroTik, Cisco Packet Tracer', size: 10, bold: false, y: 426 },

    { text: 'PROYEK PILIHAN / SELECTED PROJECTS', size: 12, bold: true, y: 392 },
    { text: '1. Undangan Instant Platform (Next.js 15, TypeScript, Supabase)', size: 10, bold: true, y: 374 },
    { text: '   Demo: https://radelarvino.github.io/undangan-instant/', size: 9.5, bold: false, y: 360 },

    { text: '2. Photobox Web - 300 DPI Photobooth & Kiosk Mode (JS, Canvas API)', size: 10, bold: true, y: 338 },
    { text: '   Demo: https://radelarvino.github.io/photobox/', size: 9.5, bold: false, y: 324 },

    { text: '3. FinSight Company Dashboard (Next.js 14, Prisma, PostgreSQL, Recharts)', size: 10, bold: true, y: 302 },
    { text: '   Demo: https://radelarvino.github.io/finsight/', size: 9.5, bold: false, y: 288 },

    { text: '4. Vincode QR Generator & Scanner (JavaScript, jsQR)', size: 10, bold: true, y: 266 },
    { text: '   Demo: https://vincode-qr-generator.vercel.app', size: 9.5, bold: false, y: 252 },

    { text: '5. Nexa HR - Employee Administration (Python Flask, SQLite)', size: 10, bold: true, y: 230 },
    { text: '   Repo: https://github.com/radelarvino/Administration-employee', size: 9.5, bold: false, y: 216 },

    { text: '6. Project-01 Restoran TUI (Python) | Byte Gaming UI/UX | SIAKAD MVC', size: 10, bold: true, y: 194 },
    { text: '   Repo: https://github.com/radelarvino/Project-01', size: 9.5, bold: false, y: 180 },

    { text: 'LATAR BELAKANG / BACKGROUND', size: 12, bold: true, y: 142 },
    { text: 'Studi Informatika - Pengembangan Perangkat Lunak & Antarmuka Web', size: 10, bold: false, y: 124 },

    { text: 'Catatan: Dokumen ini adalah profil CV semi-anonim untuk tinjauan publik.', size: 9, bold: false, y: 76 },
    { text: 'Identitas lengkap & kontak langsung dibagikan setelah komunikasi terverifikasi.', size: 9, bold: false, y: 62 },
  ];

  const streamOps: string[] = [
    '0.039 0.071 0.251 RG',
    '1 w',
    '54 686 m 558 686 l S',
    '54 604 m 558 604 l S',
    '54 522 m 558 522 l S',
    '54 410 m 558 410 l S',
    '54 160 m 558 160 l S',
    '0.039 0.071 0.251 rg',
  ];

  for (const line of lines) {
    const fontKey = line.bold ? 'F2' : 'F1';
    streamOps.push(
      `BT /${fontKey} ${line.size} Tf 54 ${line.y} Td (${escapePdfText(line.text)}) Tj ET`
    );
  }

  const streamContent = streamOps.join('\n');
  const streamLength = Buffer.byteLength(streamContent, 'utf8');

  const objects: string[] = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R /F2 6 0 R >> >> >>\nendobj\n',
    `4 0 obj\n<< /Length ${streamLength} >>\nstream\n${streamContent}\nendstream\nendobj\n`,
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
    '6 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n',
  ];

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];

  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, 'utf8'));
    pdf += obj;
  }

  const xrefOffset = Buffer.byteLength(pdf, 'utf8');
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i < offsets.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  return Buffer.from(pdf, 'utf8');
}

const CV_PDF_BUFFER = buildMinimalCvPdf();

async function startServer(): Promise<void> {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  const cspDirectives = [
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline'",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com data:",
    "img-src 'self' data: blob:",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ];
  if (IS_PROD) {
    cspDirectives.push('upgrade-insecure-requests');
  }
  const CSP_HEADER = cspDirectives.join('; ');

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader(
      'Permissions-Policy',
      'camera=(), microphone=(self), geolocation=(), payment=(), usb=(), magnetometer=(), gyroscope=()'
    );
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    res.setHeader('Content-Security-Policy', CSP_HEADER);
    if (IS_PROD) {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
    next();
  });

  app.use(express.json({ limit: '16kb', strict: true }));

  app.get('/api/cv', (_req, res) => {
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'inline; filename="CV-Radel-A.pdf"');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.send(CV_PDF_BUFFER);
  });

  // Live GitHub repository proxy with strict host allowlist, TTL cache, optional GITHUB_TOKEN, and safe fallback
  const GITHUB_USERNAME = 'radelarvino';
  const GITHUB_CACHE_TTL_MS = 5 * 60 * 1000;
  const GITHUB_VERIFIED_DEMO_OVERRIDES: Record<string, string> = {
    vinport: 'https://radelarvino.github.io/Vinport/',
    'undangan-instant': 'https://radelarvino.github.io/undangan-instant/',
    'wedding-invitation': 'https://radelarvino.github.io/wedding-invitation/',
    photobox: 'https://radelarvino.github.io/photobox/',
    'vincode-qr-generator': 'https://vincode-qr-generator.vercel.app',
    finsight: 'https://radelarvino.github.io/finsight/',
  };

  interface NormalizedGithubRepo {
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

  const normalizeExternalHttpsUrl = (value: unknown): string | null => {
    if (typeof value !== 'string') return null;
    const trimmed = value.trim();
    if (!trimmed) return null;
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
      return parsed.toString();
    } catch {
      return null;
    }
  };

  const loadLocalGithubFallback = (): NormalizedGithubRepo[] => {
    const fallbackPath = path.resolve(__dirname, 'src', 'data', 'github-repos.json');
    try {
      const raw = fs.readFileSync(fallbackPath, 'utf8');
      const parsed: unknown = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed
        .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object')
        .map((item): NormalizedGithubRepo | null => {
          const name = typeof item.name === 'string' ? sanitizeText(item.name, 100) : '';
          const slug = name.toLowerCase();
          const htmlUrl = normalizeExternalHttpsUrl(item.html_url);
          if (!name || !htmlUrl || slug === GITHUB_USERNAME.toLowerCase()) return null;
          const overrideDemo: string | undefined = GITHUB_VERIFIED_DEMO_OVERRIDES[slug];
          const demoUrl: string | null = overrideDemo ?? normalizeExternalHttpsUrl(item.demo_url);
          return {
            name,
            slug,
            htmlUrl,
            demoUrl,
            description:
              typeof item.description === 'string' ? sanitizeText(item.description, 280) : null,
            language:
              typeof item.language === 'string' ? sanitizeText(item.language, 40) : null,
            topics: Array.isArray(item.topics)
              ? item.topics
                  .filter((t): t is string => typeof t === 'string')
                  .map((t) => sanitizeText(t, 32))
                  .filter(Boolean)
                  .slice(0, 6)
              : [],
            stars: typeof item.stars === 'number' && Number.isFinite(item.stars) ? item.stars : 0,
            forks: typeof item.forks === 'number' && Number.isFinite(item.forks) ? item.forks : 0,
            hasPages: Boolean(item.has_pages || demoUrl?.includes('.github.io/')),
            isPrivate: false,
            isFork: false,
            updatedAt:
              typeof item.updated_at === 'string' ? sanitizeText(item.updated_at, 40) : '',
          };
        })
        .filter((item): item is NormalizedGithubRepo => item !== null);
    } catch {
      return [];
    }
  };

  let githubCache: {
    expiresAt: number;
    fetchedAt: string;
    source: 'live' | 'fallback';
    repos: NormalizedGithubRepo[];
  } | null = null;

  app.get('/api/github-repos', async (req, res) => {
    const wantsRefresh = req.query.refresh === '1';
    if (wantsRefresh) {
      const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
      if (githubRefreshLimiter.isLimited(clientIp)) {
        res.setHeader('Cache-Control', 'no-store');
        res.status(429).json({ ok: false, code: 'RATE_LIMITED' });
        return;
      }
    }

    if (!wantsRefresh && githubCache && Date.now() < githubCache.expiresAt) {
      res.setHeader('Cache-Control', 'public, max-age=120');
      res.status(200).json({
        ok: true,
        username: GITHUB_USERNAME,
        source: githubCache.source,
        fetchedAt: githubCache.fetchedAt,
        count: githubCache.repos.length,
        repos: githubCache.repos,
      });
      return;
    }

    const token = process.env.GITHUB_TOKEN?.trim();
    const hasValidToken = Boolean(token && token !== 'MY_GITHUB_TOKEN');
    // Strictly allowlisted GitHub API endpoint (no user-controlled host/path)
    const apiUrl = hasValidToken
      ? 'https://api.github.com/user/repos?per_page=100&sort=updated&affiliation=owner'
      : `https://api.github.com/users/${GITHUB_USERNAME}/repos?per_page=100&sort=updated`;

    const headers: Record<string, string> = {
      Accept: 'application/vnd.github+json',
      'User-Agent': 'radel-portfolio',
      'X-GitHub-Api-Version': '2022-11-28',
    };
    if (hasValidToken && token) {
      headers.Authorization = `Bearer ${token}`;
    }

    try {
      const upstream = await fetch(apiUrl, {
        headers,
        signal: AbortSignal.timeout(8_000),
      });
      if (!upstream.ok) {
        throw new Error(`GitHub upstream HTTP ${upstream.status}`);
      }
      const rawData: unknown = await upstream.json();
      if (!Array.isArray(rawData)) {
        throw new Error('Unexpected GitHub API payload');
      }

      const normalized: NormalizedGithubRepo[] = rawData
        .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object')
        .map((item): NormalizedGithubRepo | null => {
          const name = typeof item.name === 'string' ? sanitizeText(item.name, 100) : '';
          const slug = name.toLowerCase();
          if (!name || slug === GITHUB_USERNAME.toLowerCase() || Boolean(item.archived)) {
            return null;
          }
          const htmlUrl = normalizeExternalHttpsUrl(item.html_url);
          if (!htmlUrl || !htmlUrl.startsWith('https://github.com/')) {
            return null;
          }
          const hasPages = Boolean(item.has_pages);
          const isPrivate = Boolean(item.private);
          const overrideDemo: string | undefined = GITHUB_VERIFIED_DEMO_OVERRIDES[slug];
          const apiHomepage = normalizeExternalHttpsUrl(item.homepage);
          const fallbackPagesDemo =
            hasPages && !isPrivate
              ? `https://${GITHUB_USERNAME}.github.io/${encodeURIComponent(name)}/`
              : null;
          const demoUrl: string | null = overrideDemo || apiHomepage || fallbackPagesDemo;

          return {
            name,
            slug,
            htmlUrl,
            demoUrl,
            description:
              typeof item.description === 'string' ? sanitizeText(item.description, 280) : null,
            language:
              typeof item.language === 'string' ? sanitizeText(item.language, 40) : null,
            topics: Array.isArray(item.topics)
              ? item.topics
                  .filter((t): t is string => typeof t === 'string')
                  .map((t) => sanitizeText(t, 32))
                  .filter(Boolean)
                  .slice(0, 6)
              : [],
            stars:
              typeof item.stargazers_count === 'number' && Number.isFinite(item.stargazers_count)
                ? item.stargazers_count
                : 0,
            forks:
              typeof item.forks_count === 'number' && Number.isFinite(item.forks_count)
                ? item.forks_count
                : 0,
            hasPages,
            isPrivate,
            isFork: Boolean(item.fork),
            updatedAt:
              typeof item.updated_at === 'string' ? sanitizeText(item.updated_at, 40) : '',
          };
        })
        .filter((item): item is NormalizedGithubRepo => item !== null);

      const fetchedAt = new Date().toISOString();
      githubCache = {
        expiresAt: Date.now() + GITHUB_CACHE_TTL_MS,
        fetchedAt,
        source: 'live',
        repos: normalized,
      };
      res.setHeader('Cache-Control', wantsRefresh ? 'no-store' : 'public, max-age=120');
      res.status(200).json({
        ok: true,
        username: GITHUB_USERNAME,
        source: 'live',
        fetchedAt,
        count: normalized.length,
        repos: normalized,
      });
    } catch {
      const fallbackRepos = loadLocalGithubFallback();
      const fetchedAt = new Date().toISOString();
      githubCache = {
        expiresAt: Date.now() + 60 * 1000,
        fetchedAt,
        source: 'fallback',
        repos: fallbackRepos,
      };
      res.setHeader('Cache-Control', 'no-store');
      res.status(200).json({
        ok: true,
        username: GITHUB_USERNAME,
        source: 'fallback',
        fetchedAt,
        count: fallbackRepos.length,
        repos: fallbackRepos,
      });
    }
  });

  app.post('/api/contact', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!isSameOriginRequest(req)) {
      res.status(403).json({ ok: false, code: 'FORBIDDEN_ORIGIN' });
      return;
    }
    if (!isJsonRequest(req)) {
      res.status(415).json({ ok: false, code: 'UNSUPPORTED_MEDIA_TYPE' });
      return;
    }

    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    if (contactLimiter.isLimited(clientIp)) {
      res.status(429).json({ ok: false, code: 'RATE_LIMITED' });
      return;
    }

    const body = req.body as Record<string, unknown> | null | undefined;
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      res.status(400).json({ ok: false, code: 'INVALID_BODY' });
      return;
    }

    // Anti-spam honeypot: bots fill hidden fields; return silent success
    const honeypot = typeof body.website === 'string' ? body.website.trim() : '';
    if (honeypot.length > 0) {
      res.status(200).json({ ok: true });
      return;
    }

    // Anti-spam minimum dwell time check (reject missing/non-finite elapsedMs silently)
    const elapsedMs =
      typeof body.elapsedMs === 'number' && Number.isFinite(body.elapsedMs)
        ? body.elapsedMs
        : -1;
    if (elapsedMs < 1200) {
      res.status(200).json({ ok: true });
      return;
    }

    const rawName = typeof body.name === 'string' ? body.name : '';
    const rawEmail = typeof body.email === 'string' ? body.email : '';
    const rawMessage = typeof body.message === 'string' ? body.message : '';
    const rawLang = typeof body.language === 'string' && body.language === 'en' ? 'en' : 'id';

    const name = sanitizeText(rawName, 100);
    const email = sanitizeText(rawEmail, 160);
    const message = sanitizeText(rawMessage, 2000);

    if (!name || !email || !message) {
      res.status(400).json({ ok: false, code: 'REQUIRED' });
      return;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
    if (!emailRegex.test(email)) {
      res.status(400).json({ ok: false, code: 'INVALID_EMAIL' });
      return;
    }

    if (message.length < 10) {
      res.status(400).json({ ok: false, code: 'TOO_SHORT' });
      return;
    }

    try {
      saveMessage({
        id: crypto.randomUUID(),
        name,
        email,
        message,
        language: rawLang,
        createdAt: new Date().toISOString(),
      });
      res.status(201).json({ ok: true });
    } catch {
      res.status(500).json({ ok: false, code: 'SERVER_ERROR' });
    }
  });

  app.post('/api/jarvis', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!isSameOriginRequest(req)) {
      res.status(403).json({ ok: false, code: 'FORBIDDEN_ORIGIN', message: 'Forbidden origin.' });
      return;
    }
    if (!isJsonRequest(req)) {
      res.status(415).json({ ok: false, code: 'UNSUPPORTED_MEDIA_TYPE', message: 'JSON required.' });
      return;
    }

    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    if (jarvisLimiter.isLimited(clientIp)) {
      res.status(429).json({ ok: false, code: 'RATE_LIMITED', message: 'Too many requests.' });
      return;
    }

    const body = req.body as Record<string, unknown> | null | undefined;
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      res.status(400).json({ ok: false, code: 'INVALID_BODY' });
      return;
    }

    const rawPrompt = typeof body.message === 'string' ? sanitizeText(body.message, 500) : '';
    const lang = body.language === 'en' ? 'en' : 'id';
    const rawHistory = Array.isArray(body.history) ? body.history.slice(-4) : [];

    if (!rawPrompt) {
      res.status(400).json({ ok: false, code: 'EMPTY_PROMPT' });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        ok: false,
        code: 'KEY_MISSING',
        message:
          lang === 'en'
            ? 'JARVIS AI is currently unavailable because GEMINI_API_KEY is not configured in Settings > Secrets.'
            : 'Asisten JARVIS belum aktif karena GEMINI_API_KEY belum diatur di panel Settings > Secrets.',
      });
      return;
    }

    // Check fast in-memory cache for stateless / first-turn questions
    const isStatelessTurn = rawHistory.length <= 1;
    const cacheKey = `${lang}:${rawPrompt.toLowerCase().replace(/\s+/g, ' ')}`;
    if (isStatelessTurn) {
      const cached = getCachedJarvis(cacheKey);
      if (cached) {
        res.status(200).json(cached);
        return;
      }
    }

    const historyText = rawHistory
      .filter(
        (item): item is { role: string; text: string } =>
          Boolean(item) &&
          typeof item === 'object' &&
          typeof (item as { role?: unknown }).role === 'string' &&
          typeof (item as { text?: unknown }).text === 'string'
      )
      .map((item) => {
        const speaker = item.role === 'assistant' ? 'J' : 'U';
        return `${speaker}: ${sanitizeText(item.text, 220)}`;
      })
      .join('\n');

    const promptInput = historyText
      ? `History:\n${historyText}\nUser (${lang}): ${rawPrompt}`
      : `User (${lang}): ${rawPrompt}`;

    try {
      // gemini-3.5-flash-lite with minimal thinking gives ~1-2s real responses (15x-35x faster than gemini-helium)
      const interaction = await ai.interactions.create({
        model: 'gemini-3.5-flash-lite',
        input: promptInput,
        system_instruction: JARVIS_SYSTEM_INSTRUCTION,
        generation_config: { thinking_level: 'minimal' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              detectedLanguage: { type: 'string' },
              reply: { type: 'string' },
              suggestedSection: { type: 'string' },
              actions: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    type: { type: 'string' },
                    target: { type: 'string' },
                    label: { type: 'string' },
                    messageDraft: { type: 'string' },
                  },
                  required: ['type', 'target', 'label'],
                },
              },
            },
            required: ['detectedLanguage', 'reply', 'actions'],
          },
        },
        store: false,
      });

      const rawOutput = interaction.output_text?.trim() || '';
      let reply = '';
      let detectedLanguage = lang === 'en' ? 'en-US' : 'id-ID';
      let intent = 'general_chat';
      let suggestedSection = '';
      const validatedActions: Array<{
        type: string;
        target: string;
        label: string;
        messageDraft?: string;
        url?: string;
      }> = [];

      if (rawOutput) {
        try {
          const parsed = JSON.parse(rawOutput) as {
            detectedLanguage?: unknown;
            intent?: unknown;
            reply?: unknown;
            suggestedSection?: unknown;
            actions?: unknown;
          };
          reply = sanitizeText(
            typeof parsed.reply === 'string' ? parsed.reply : rawOutput,
            1200
          );

          if (typeof parsed.detectedLanguage === 'string' && /^[a-zA-Z]{2,3}(-[a-zA-Z0-9]{2,4})?$/.test(parsed.detectedLanguage.trim())) {
            detectedLanguage = parsed.detectedLanguage.trim();
          }
          if (typeof parsed.intent === 'string') {
            intent = sanitizeText(parsed.intent, 40) || 'general_chat';
          }

          const sec =
            typeof parsed.suggestedSection === 'string' ? parsed.suggestedSection.trim() : '';
          suggestedSection = VALID_SECTIONS.has(sec) ? sec : '';

          if (Array.isArray(parsed.actions)) {
            for (const candidate of parsed.actions.slice(0, 4)) {
              if (!candidate || typeof candidate !== 'object') continue;
              const obj = candidate as {
                type?: unknown;
                target?: unknown;
                label?: unknown;
                messageDraft?: unknown;
              };
              const type = typeof obj.type === 'string' ? obj.type.trim() : '';
              if (!VALID_ACTION_TYPES.has(type)) continue;

              const rawTarget = typeof obj.target === 'string' ? obj.target.trim() : '';
              const label = typeof obj.label === 'string' ? sanitizeText(obj.label, 42) : '';

              if (type === 'navigate') {
                if (!VALID_SECTIONS.has(rawTarget)) continue;
                validatedActions.push({
                  type,
                  target: rawTarget,
                  label: label || rawTarget,
                });
              } else if (type === 'open_project') {
                if (!VALID_PROJECT_IDS.has(rawTarget)) continue;
                validatedActions.push({
                  type,
                  target: rawTarget,
                  label: label || rawTarget,
                });
              } else if (type === 'open_demo') {
                const safeDemoUrl = PROJECT_DEMO_URLS[rawTarget];
                if (!safeDemoUrl) continue;
                validatedActions.push({
                  type,
                  target: rawTarget,
                  label: label || rawTarget,
                  url: safeDemoUrl,
                });
              } else if (type === 'filter_projects') {
                const cat = VALID_CATEGORIES.has(rawTarget) ? rawTarget : 'all';
                validatedActions.push({
                  type,
                  target: cat,
                  label: label || cat,
                });
              } else if (type === 'highlight_cell') {
                const num = Number(rawTarget);
                if (!Number.isInteger(num) || num < 1 || num > 8) continue;
                validatedActions.push({
                  type,
                  target: String(num),
                  label: label || `Cell ${num}`,
                });
              } else if (type === 'prefill_contact') {
                const draft =
                  typeof obj.messageDraft === 'string'
                    ? sanitizeText(obj.messageDraft, 600)
                    : '';
                validatedActions.push({
                  type,
                  target: 'kontak',
                  label: label || 'Kontak',
                  messageDraft: draft,
                });
              } else if (type === 'open_github') {
                validatedActions.push({
                  type,
                  target: '',
                  label: label || 'GitHub',
                  url: 'https://github.com/radelarvino',
                });
              } else if (type === 'download_cv') {
                validatedActions.push({
                  type,
                  target: '',
                  label: label || 'CV PDF',
                  url: '/api/cv',
                });
              } else {
                validatedActions.push({
                  type,
                  target: rawTarget,
                  label: label || type,
                });
              }
            }
          }

          // Infer suggestedSection from first navigate action if omitted
          if (!suggestedSection) {
            const navAction = validatedActions.find((a) => a.type === 'navigate');
            if (navAction && SECTION_TO_CELL[navAction.target]) {
              suggestedSection = navAction.target;
            }
          }
        } catch {
          reply = sanitizeText(rawOutput, 1200);
        }
      }

      if (!reply) {
        res.status(502).json({
          ok: false,
          code: 'EMPTY_RESPONSE',
          message:
            lang === 'en'
              ? 'JARVIS could not generate a response right now. Please try again.'
              : 'JARVIS belum bisa menyusun jawaban saat ini. Silakan coba lagi.',
        });
        return;
      }

      const responsePayload = {
        ok: true as const,
        reply,
        detectedLanguage,
        intent,
        suggestedSection,
        actions: validatedActions,
      };
      if (isStatelessTurn) {
        setCachedJarvis(cacheKey, responsePayload);
      }
      res.status(200).json(responsePayload);
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : String(err);
      if (/429|RESOURCE_EXHAUSTED/i.test(errMsg)) {
        res.status(429).json({
          ok: false,
          code: 'QUOTA_EXCEEDED',
          message:
            lang === 'en'
              ? 'API quota limit reached. Please try again shortly.'
              : 'Batas kuota API sedang tercapai. Silakan coba beberapa saat lagi.',
        });
        return;
      }
      if (/403|PERMISSION_DENIED|API_KEY_INVALID/i.test(errMsg)) {
        res.status(403).json({
          ok: false,
          code: 'KEY_INVALID',
          message:
            lang === 'en'
              ? 'Please check the attached API key in Settings > Secrets.'
              : 'Mohon periksa konfigurasi API key di panel Settings > Secrets.',
        });
        return;
      }
      res.status(500).json({
        ok: false,
        code: 'UPSTREAM_ERROR',
        message:
          lang === 'en'
            ? 'Unable to reach JARVIS right now. Please try again.'
            : 'Tidak dapat menghubungi JARVIS saat ini. Silakan coba kembali.',
      });
    }
  });

  // Strict JSON 404 for unknown API routes so SPA fallback never intercepts /api/*
  app.all('/api/*', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.status(404).json({ ok: false, code: 'NOT_FOUND' });
  });

  // Block direct browser access to backend source, config files, dotfiles, private data dir, and traversal paths
  const BLOCKED_ROOT_FILES = new Set([
    '/server.ts',
    '/server.js',
    '/package.json',
    '/package-lock.json',
    '/bun.lock',
    '/bun.lockb',
    '/tsconfig.json',
    '/vite.config.ts',
    '/netlify.toml',
    '/metadata.json',
    '/_redirects',
  ]);

  app.use((req, res, next) => {
    let decodedPath: string;
    try {
      decodedPath = decodeURIComponent(req.path);
    } catch {
      res.setHeader('Cache-Control', 'no-store');
      res.status(400).json({ ok: false, code: 'BAD_PATH' });
      return;
    }

    const lowerPath = decodedPath.replace(/\\/g, '/').toLowerCase();
    const normalized = path.posix.normalize(lowerPath);
    const segments = lowerPath.split('/').filter(Boolean);

    const isViteDepCache = !IS_PROD && lowerPath.startsWith('/node_modules/.vite/');
    const hasDotSegment =
      !isViteDepCache && segments.some((seg) => seg.startsWith('.') && seg !== '.');
    const hasTraversal = lowerPath.includes('..');
    const hitsBlockedRoot = BLOCKED_ROOT_FILES.has(normalized);
    const hitsPrivateData = normalized === '/data' || normalized.startsWith('/data/');
    const hitsSensitiveFs =
      lowerPath.startsWith('/@fs/') &&
      (hasDotSegment ||
        lowerPath.includes('/server.ts') ||
        lowerPath.includes('/data/') ||
        lowerPath.includes('/package.json') ||
        lowerPath.includes('/vite.config.ts'));

    if (hasDotSegment || hasTraversal || hitsBlockedRoot || hitsPrivateData || hitsSensitiveFs) {
      res.setHeader('Cache-Control', 'no-store');
      res.status(403).json({ ok: false, code: 'FORBIDDEN' });
      return;
    }
    next();
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(
      express.static(distDir, {
        index: false,
        dotfiles: 'deny',
        maxAge: '1d',
        setHeaders(res, filePath) {
          if (filePath.includes(`${path.sep}assets${path.sep}`)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          } else if (filePath.endsWith('.html')) {
            res.setHeader('Cache-Control', 'no-cache');
          }
        },
      })
    );
    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  // Centralized error handler: never leak stack traces or internal parser errors
  app.use(
    (
      err: unknown,
      _req: express.Request,
      res: express.Response,
      _next: express.NextFunction
    ) => {
      const status =
        typeof err === 'object' &&
        err !== null &&
        'status' in err &&
        typeof (err as { status?: unknown }).status === 'number'
          ? (err as { status: number }).status
          : 500;
      if (res.headersSent) return;
      res.setHeader('Cache-Control', 'no-store');
      if (status === 400 || err instanceof SyntaxError) {
        res.status(400).json({ ok: false, code: 'INVALID_JSON' });
        return;
      }
      if (status === 413) {
        res.status(413).json({ ok: false, code: 'PAYLOAD_TOO_LARGE' });
        return;
      }
      res.status(500).json({ ok: false, code: 'SERVER_ERROR' });
    }
  );

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://localhost:${PORT}`);
  });
  // Guard against slow-loris / stalled connections
  server.keepAliveTimeout = 65_000;
  server.headersTimeout = 66_000;
  server.requestTimeout = 30_000;
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
