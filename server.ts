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

// Per-IP sliding window rate limiter: max 5 requests per 10 minutes
const RATE_WINDOW_MS = 10 * 60 * 1000;
const RATE_MAX_REQUESTS = 5;
const rateBuckets = new Map<string, number[]>();

function isRateLimited(ip: string): boolean {
  const now = Date.now();
  const timestamps = (rateBuckets.get(ip) || []).filter((t) => now - t < RATE_WINDOW_MS);
  if (timestamps.length >= RATE_MAX_REQUESTS) {
    rateBuckets.set(ip, timestamps);
    return true;
  }
  timestamps.push(now);
  rateBuckets.set(ip, timestamps);
  if (rateBuckets.size > 2000) {
    for (const [key, list] of rateBuckets.entries()) {
      const fresh = list.filter((t) => now - t < RATE_WINDOW_MS);
      if (fresh.length === 0) {
        rateBuckets.delete(key);
      } else {
        rateBuckets.set(key, fresh);
      }
    }
  }
  return false;
}

// Per-IP sliding window rate limiter for JARVIS: max 15 requests per 5 minutes
const JARVIS_WINDOW_MS = 5 * 60 * 1000;
const JARVIS_MAX_REQUESTS = 15;
const jarvisBuckets = new Map<string, number[]>();

function isJarvisRateLimited(ip: string): boolean {
  const now = Date.now();
  const timestamps = (jarvisBuckets.get(ip) || []).filter((t) => now - t < JARVIS_WINDOW_MS);
  if (timestamps.length >= JARVIS_MAX_REQUESTS) {
    jarvisBuckets.set(ip, timestamps);
    return true;
  }
  timestamps.push(now);
  jarvisBuckets.set(ip, timestamps);
  return false;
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
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  let existing: StoredMessage[] = [];
  if (fs.existsSync(MESSAGES_FILE)) {
    try {
      const raw = fs.readFileSync(MESSAGES_FILE, 'utf8');
      const parsed: unknown = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        existing = parsed as StoredMessage[];
      }
    } catch {
      existing = [];
    }
  }
  existing.push(entry);
  const tempFile = path.resolve(DATA_DIR, `messages.${crypto.randomUUID()}.tmp`);
  if (!tempFile.startsWith(DATA_DIR + path.sep)) {
    throw new Error('Invalid temp file path.');
  }
  fs.writeFileSync(tempFile, JSON.stringify(existing, null, 2), { encoding: 'utf8', mode: 0o600 });
  fs.renameSync(tempFile, MESSAGES_FILE);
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

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.use(express.json({ limit: '16kb' }));

  app.get('/api/cv', (_req, res) => {
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'inline; filename="CV-Radel-A.pdf"');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.send(CV_PDF_BUFFER);
  });

  app.post('/api/contact', (req, res) => {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    if (isRateLimited(clientIp)) {
      res.status(429).json({ ok: false, code: 'RATE_LIMITED' });
      return;
    }

    const body = req.body as Record<string, unknown> | null | undefined;
    if (!body || typeof body !== 'object') {
      res.status(400).json({ ok: false, code: 'INVALID_BODY' });
      return;
    }

    // Anti-spam honeypot: bots fill hidden fields; return silent success
    const honeypot = typeof body.website === 'string' ? body.website.trim() : '';
    if (honeypot.length > 0) {
      res.status(200).json({ ok: true });
      return;
    }

    // Anti-spam minimum dwell time check
    const elapsedMs = typeof body.elapsedMs === 'number' ? body.elapsedMs : 5000;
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
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    if (isJarvisRateLimited(clientIp)) {
      res.status(429).json({ ok: false, code: 'RATE_LIMITED', message: 'Too many requests.' });
      return;
    }

    const body = req.body as Record<string, unknown> | null | undefined;
    if (!body || typeof body !== 'object') {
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
          reply = typeof parsed.reply === 'string' ? parsed.reply.trim() : rawOutput;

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
          reply = rawOutput;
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

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir, { index: false }));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
