import { FormEvent, useEffect, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Mic,
  MicOff,
  RotateCcw,
  Send,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { Language, ProjectCategory, ThemeMode } from '../data/types';
import { SECTIONS } from '../data/translations';

export type JarvisActionType =
  | 'navigate'
  | 'filter_projects'
  | 'open_project'
  | 'close_modal'
  | 'open_demo'
  | 'download_cv'
  | 'set_theme_dark'
  | 'set_theme_light'
  | 'pause_motion'
  | 'resume_motion'
  | 'switch_lang_id'
  | 'switch_lang_en'
  | 'open_github'
  | 'highlight_cell'
  | 'prefill_contact'
  | 'scroll_top'
  | 'scroll_bottom';

export interface JarvisAction {
  type: JarvisActionType;
  target?: string;
  label?: string;
  messageDraft?: string;
  url?: string;
}

interface ChatMessage {
  id: string;
  role: 'assistant' | 'user';
  text: string;
  detectedLanguage?: string;
  intent?: string;
  suggestedSection?: string;
  actions?: JarvisAction[];
  isError?: boolean;
  retryPrompt?: string;
}

interface JarvisAssistantProps {
  language: Language;
  motionPaused: boolean;
  isOpen: boolean;
  onToggleOpen: (open: boolean) => void;
  onNavigate: (sectionId: string, cell: number) => void;
  onFilterProjects: (category: ProjectCategory) => void;
  onOpenProjectById: (projectId: string) => void;
  onCloseProjectModal: () => void;
  onSetTheme: (theme: ThemeMode) => void;
  onSetMotionPaused: (paused: boolean) => void;
  onSetLanguage: (lang: Language) => void;
  onHighlightCell: (cell: number) => void;
  onPrefillContact: (draftText: string) => void;
}

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

function isSafeActionUrl(url: string | undefined): url is string {
  if (!url) return false;
  try {
    const parsed = new URL(url, window.location.origin);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function getSpeechRecognitionCtor(): (new () => SpeechRecognitionInstance) | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionInstance;
    webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

const UI_TEXT = {
  id: {
    buttonLabel: 'Tanya J.A.R.V.I.S.',
    title: 'J.A.R.V.I.S.',
    subtitle: 'Asisten multibahasa & kontrol multi-perintah',
    greeting:
      'Selamat datang. Saya J.A.R.V.I.S. — asisten portofolio semi-anonim Radel A. yang memahami berbagai bahasa dan perintah gabungan. Anda dapat bertanya bebas atau meminta saya mengganti tema, bahasa, memfilter & membuka proyek, menyorot sel Tesseract, membuka tautan CV, hingga menyiapkan draf pesan kontak.',
    placeholder: 'Ketik perintah dalam bahasa apa saja...',
    send: 'Kirim',
    micStart: 'Bicara ke J.A.R.V.I.S.',
    micStop: 'Hentikan rekaman suara',
    close: 'Tutup J.A.R.V.I.S.',
    reset: 'Hapus riwayat chat',
    retry: 'Coba lagi',
    voiceOn: 'Suara aktif',
    voiceOff: 'Suara nonaktif',
    thinking: 'J.A.R.V.I.S. memetakan maksud & perintah...',
    jumpPrefix: 'Buka bagian',
    runActionFallback: 'Jalankan aksi',
    prompts: [
      'Ganti mode terang, filter full-stack, buka FinSight',
      'Buka demo Photobox',
      'Sorot sel 5 lalu jelaskan tech stack',
      'ライトモードにして、CVを見たい',
    ],
    rateError: 'Terlalu banyak pertanyaan beruntun. Tunggu sebentar lalu coba lagi.',
    networkError: 'Koneksi ke J.A.R.V.I.S. terganggu. Silakan coba kembali.',
  },
  en: {
    buttonLabel: 'Ask J.A.R.V.I.S.',
    title: 'J.A.R.V.I.S.',
    subtitle: 'Multilingual assistant & multi-command control',
    greeting:
      "Welcome. I am J.A.R.V.I.S., Radel A.'s multilingual semi-anonymous portfolio assistant. Speak or type in any language — ask about projects or chain commands like switching theme, language, filtering/opening case studies, lighting Tesseract cells, opening the CV link, or drafting a contact message.",
    placeholder: 'Type a command in any language...',
    send: 'Send',
    micStart: 'Speak to J.A.R.V.I.S.',
    micStop: 'Stop voice input',
    close: 'Close J.A.R.V.I.S.',
    reset: 'Clear chat history',
    retry: 'Retry',
    voiceOn: 'Voice on',
    voiceOff: 'Voice off',
    thinking: 'J.A.R.V.I.S. is mapping intent & actions...',
    jumpPrefix: 'Go to section',
    runActionFallback: 'Run action',
    prompts: [
      'Switch to light mode, filter full-stack, open FinSight',
      'Open Photobox live demo',
      'Highlight cell 5 and explain tech stack',
      'Gelapin dong terus mau lihat karya front-end',
    ],
    rateError: 'Too many requests in a row. Please pause briefly and try again.',
    networkError: 'Unable to reach J.A.R.V.I.S. right now. Please try again.',
  },
};

export function JarvisAssistant({
  language,
  motionPaused,
  isOpen,
  onToggleOpen,
  onNavigate,
  onFilterProjects,
  onOpenProjectById,
  onCloseProjectModal,
  onSetTheme,
  onSetMotionPaused,
  onSetLanguage,
  onHighlightCell,
  onPrefillContact,
}: JarvisAssistantProps) {
  const t = UI_TEXT[language];
  const [messages, setMessages] = useState<ChatMessage[]>(() => [
    { id: 'welcome', role: 'assistant', text: UI_TEXT[language].greeting },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [voiceEnabled, setVoiceEnabled] = useState(false);
  const [listening, setListening] = useState(false);
  const [speechSupported] = useState<boolean>(() => Boolean(getSpeechRecognitionCtor()));

  const listEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);

  useEffect(() => {
    setMessages((prev) =>
      prev.length === 1 && prev[0].id === 'welcome'
        ? [{ id: 'welcome', role: 'assistant', text: t.greeting }]
        : prev
    );
  }, [language, t.greeting]);

  useEffect(() => {
    if (isOpen) {
      inputRef.current?.focus();
    }
  }, [isOpen]);

  useEffect(() => {
    listEndRef.current?.scrollIntoView({ behavior: motionPaused ? 'auto' : 'smooth' });
  }, [messages, loading, isOpen, motionPaused]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onToggleOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onToggleOpen]);

  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.stop();
      } catch {}
    };
  }, []);

  const speakText = (text: string, langTag?: string) => {
    if (!voiceEnabled || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = langTag || (language === 'id' ? 'id-ID' : 'en-US');
      utter.rate = 1.03;
      utter.pitch = 0.94;
      window.speechSynthesis.speak(utter);
    } catch {}
  };

  const executeSingleAction = (action: JarvisAction) => {
    switch (action.type) {
      case 'navigate': {
        const sec = SECTIONS.find((s) => s.id === action.target);
        if (sec) onNavigate(sec.id, sec.cell);
        break;
      }
      case 'set_theme_dark':
        onSetTheme('dark');
        break;
      case 'set_theme_light':
        onSetTheme('light');
        break;
      case 'pause_motion':
        onSetMotionPaused(true);
        break;
      case 'resume_motion':
        onSetMotionPaused(false);
        break;
      case 'switch_lang_id':
        onSetLanguage('id');
        break;
      case 'switch_lang_en':
        onSetLanguage('en');
        break;
      case 'filter_projects': {
        const cat = (action.target || 'all') as ProjectCategory;
        onFilterProjects(cat);
        onNavigate('portofolio', 6);
        break;
      }
      case 'open_project':
        if (action.target) {
          onOpenProjectById(action.target);
        }
        break;
      case 'close_modal':
        onCloseProjectModal();
        break;
      case 'highlight_cell': {
        const num = Number(action.target);
        if (Number.isInteger(num) && num >= 1 && num <= 8) {
          onHighlightCell(num);
        }
        break;
      }
      case 'prefill_contact':
        onNavigate('kontak', 8);
        if (action.messageDraft) {
          onPrefillContact(action.messageDraft);
        }
        break;
      case 'scroll_top':
        window.scrollTo({ top: 0, behavior: motionPaused ? 'auto' : 'smooth' });
        break;
      case 'scroll_bottom':
        window.scrollTo({
          top: document.documentElement.scrollHeight,
          behavior: motionPaused ? 'auto' : 'smooth',
        });
        break;
      case 'open_demo':
      case 'download_cv':
      case 'open_github':
        // Rendered as explicit safe <a> link buttons to avoid iframe popup blocking
        break;
    }
  };

  const sendPrompt = async (promptText: string) => {
    const trimmed = promptText.trim();
    if (!trimmed || loading) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: trimmed,
    };

    const historySnapshot = messages
      .filter((m) => !m.isError && m.id !== 'welcome')
      .slice(-4)
      .map((m) => ({ role: m.role, text: m.text.slice(0, 220) }));

    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setLoading(true);

    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 25_000);
    try {
      const res = await fetch('/api/jarvis', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          message: trimmed,
          language,
          history: historySnapshot,
        }),
      });

      const data = (await res.json().catch(() => null)) as
        | {
            ok?: boolean;
            reply?: string;
            detectedLanguage?: string;
            intent?: string;
            suggestedSection?: string;
            actions?: JarvisAction[];
            message?: string;
          }
        | null;

      if (!res.ok || !data?.ok || !data.reply) {
        const errorText =
          data?.message || (res.status === 429 ? t.rateError : t.networkError);
        setMessages((prev) => [
          ...prev,
          {
            id: `e-${Date.now()}`,
            role: 'assistant',
            text: errorText,
            isError: true,
            retryPrompt: trimmed,
          },
        ]);
        return;
      }

      const actions = Array.isArray(data.actions) ? data.actions : [];
      const botMsg: ChatMessage = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        text: data.reply,
        detectedLanguage: data.detectedLanguage,
        intent: data.intent,
        suggestedSection: data.suggestedSection || undefined,
        actions,
      };
      setMessages((prev) => [...prev, botMsg]);
      speakText(data.reply, data.detectedLanguage);

      // Automatically execute safe immediate UI actions in order
      for (const act of actions) {
        if (act.type !== 'download_cv' && act.type !== 'open_github' && act.type !== 'open_demo') {
          executeSingleAction(act);
        }
      }
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: 'assistant',
          text: t.networkError,
          isError: true,
          retryPrompt: trimmed,
        },
      ]);
    } finally {
      window.clearTimeout(timeoutId);
      setLoading(false);
    }
  };

  const handleToggleMic = () => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) return;

    if (listening && recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {}
      setListening(false);
      return;
    }

    const rec = new Ctor();
    rec.lang = language === 'id' ? 'id-ID' : 'en-US';
    rec.interimResults = false;
    rec.maxAlternatives = 1;

    rec.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript?.trim();
      if (transcript) {
        setInput(transcript);
        void sendPrompt(transcript);
      }
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);

    recognitionRef.current = rec;
    setListening(true);
    try {
      rec.start();
    } catch {
      setListening(false);
    }
  };

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    void sendPrompt(input);
  };

  const handleReset = () => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setMessages([{ id: 'welcome', role: 'assistant', text: t.greeting }]);
  };

  const handleJump = (sectionId: string) => {
    const match = SECTIONS.find((s) => s.id === sectionId);
    if (!match) return;
    onNavigate(match.id, match.cell);
    if (window.innerWidth < 640) {
      onToggleOpen(false);
    }
  };

  const renderActionControl = (act: JarvisAction, idx: number) => {
    const label = act.label || t.runActionFallback;
    if (act.type === 'download_cv') {
      return (
        <a
          key={`${act.type}-${idx}`}
          href="/api/cv"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1.5 rounded-md bg-[var(--bg-canvas)] border border-[var(--border-strong)] text-[var(--text-primary)] hover:opacity-85"
        >
          <span>{label}</span>
          <ArrowUpRight className="w-3.5 h-3.5" />
        </a>
      );
    }
    if ((act.type === 'open_github' || act.type === 'open_demo') && isSafeActionUrl(act.url)) {
      return (
        <a
          key={`${act.type}-${idx}`}
          href={act.url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1.5 rounded-md bg-[var(--bg-canvas)] border border-[var(--border-strong)] text-[var(--text-primary)] hover:opacity-85"
        >
          <span>{label}</span>
          <ArrowUpRight className="w-3.5 h-3.5" />
        </a>
      );
    }
    return (
      <button
        key={`${act.type}-${idx}`}
        type="button"
        onClick={() => executeSingleAction(act)}
        className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1.5 rounded-md bg-[var(--bg-canvas)] border border-[var(--border-strong)] text-[var(--text-primary)] hover:opacity-85 cursor-pointer"
      >
        <span>{label}</span>
        <ArrowUpRight className="w-3.5 h-3.5" />
      </button>
    );
  };

  return (
    <>
      {/* Sleek Floating Mark 85 Arc-Reactor J.A.R.V.I.S. Orb */}
      <button
        type="button"
        onClick={() => onToggleOpen(!isOpen)}
        aria-expanded={isOpen}
        aria-controls="jarvis-panel"
        aria-label={isOpen ? t.close : t.buttonLabel}
        className="fixed bottom-4 right-4 z-40 h-12 sm:h-13 px-3.5 sm:px-4 rounded-full bg-[#0a0f1e]/92 dark:bg-[#0c1324]/92 border border-[#64DBE2]/45 text-[#F1EFE9] shadow-[0_12px_36px_-10px_rgba(100,219,226,0.34)] backdrop-blur-md flex items-center gap-2.5 cursor-pointer hover:border-[#E6AD4A]/75 transition-all duration-200 whitespace-nowrap"
      >
        <svg
          viewBox="0 0 36 36"
          className={`w-6 h-6 shrink-0 ${motionPaused ? '' : 'animate-[spin_14s_linear_infinite]'}`}
          fill="none"
          aria-hidden="true"
        >
          <circle cx="18" cy="18" r="15" stroke="#64DBE2" strokeOpacity="0.68" strokeWidth="1.5" strokeDasharray="8 4" />
          <circle cx="18" cy="18" r="10.5" stroke="#E6AD4A" strokeOpacity="0.86" strokeWidth="1.6" strokeDasharray="16 8" />
          <polygon points="18,22.5 13.5,14.5 22.5,14.5" stroke="#F1EFE9" strokeWidth="1.3" fill="rgba(100,219,226,0.32)" />
        </svg>
        <span className="font-display font-semibold text-xs tracking-wider">J.A.R.V.I.S.</span>
      </button>

      {/* Holographic Command Drawer */}
      {isOpen && (
        <section
          id="jarvis-panel"
          role="dialog"
          aria-modal="false"
          aria-label="J.A.R.V.I.S. Web Assistant"
          className="fixed bottom-20 right-4 z-50 w-[calc(100vw-2rem)] max-w-[420px] h-[min(580px,76vh)] rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)]/95 backdrop-blur-xl shadow-[0_24px_60px_-16px_rgba(0,0,0,0.72)] flex flex-col overflow-hidden text-[var(--text-primary)]"
        >
          {/* Header */}
          <div className="px-4 py-3.5 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2">
            <div className="flex items-center gap-3 min-w-0">
              <svg
                viewBox="0 0 36 36"
                className={`w-8 h-8 shrink-0 ${motionPaused ? '' : 'animate-[spin_18s_linear_infinite]'}`}
                fill="none"
                aria-hidden="true"
              >
                <circle cx="18" cy="18" r="15" stroke="#64DBE2" strokeWidth="1.4" strokeDasharray="10 5" />
                <circle cx="18" cy="18" r="10" stroke="#E6AD4A" strokeWidth="1.4" strokeDasharray="12 6" />
                <circle cx="18" cy="18" r="3.8" fill="#64DBE2" />
              </svg>
              <div className="min-w-0">
                <h2 className="font-display font-bold text-sm tracking-wide text-[var(--text-primary)]">
                  {t.title}
                </h2>
                <p className="text-[11px] text-[var(--text-muted)] truncate">{t.subtitle}</p>
              </div>
            </div>

            <div className="flex items-center gap-0.5 shrink-0">
              <button
                type="button"
                onClick={handleReset}
                aria-label={t.reset}
                title={t.reset}
                className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-subtle)] transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  const next = !voiceEnabled;
                  setVoiceEnabled(next);
                  if (!next && typeof window !== 'undefined' && 'speechSynthesis' in window) {
                    window.speechSynthesis.cancel();
                  }
                }}
                aria-label={voiceEnabled ? t.voiceOn : t.voiceOff}
                aria-pressed={voiceEnabled}
                title={voiceEnabled ? t.voiceOn : t.voiceOff}
                className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-subtle)] transition-colors cursor-pointer"
              >
                {voiceEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={() => onToggleOpen(false)}
                aria-label={t.close}
                className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-subtle)] transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3.5 text-sm">
            {messages.map((msg) => {
              const secObj = msg.suggestedSection
                ? SECTIONS.find((s) => s.id === msg.suggestedSection)
                : null;
              const hasDuplicateNav = Boolean(
                secObj && msg.actions?.some((a) => a.type === 'navigate' && a.target === secObj.id)
              );
              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[92%] rounded-xl px-3.5 py-2.5 leading-relaxed ${
                      msg.role === 'user'
                        ? 'btn-primary-gradient font-medium'
                        : msg.isError
                          ? 'bg-rose-500/12 border border-rose-500/35 text-[var(--text-primary)]'
                          : 'bg-[var(--bg-surface-subtle)] border border-[var(--border-subtle)] text-[var(--text-primary)]'
                    }`}
                  >
                    <p>{msg.text}</p>
                    {(msg.actions?.length || (secObj && !hasDuplicateNav) || msg.retryPrompt) && (
                      <div className="mt-2.5 flex flex-wrap gap-2">
                        {msg.actions?.map((act, idx) => renderActionControl(act, idx))}
                        {secObj && !hasDuplicateNav && (
                          <button
                            type="button"
                            onClick={() => handleJump(secObj.id)}
                            className="inline-flex items-center gap-1 text-xs font-semibold underline underline-offset-4 py-1 text-[var(--text-primary)] hover:opacity-80 cursor-pointer"
                          >
                            <span>
                              {t.jumpPrefix}: {secObj.label[language]}
                            </span>
                            <ArrowUpRight className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {msg.retryPrompt && (
                          <button
                            type="button"
                            onClick={() => void sendPrompt(msg.retryPrompt!)}
                            className="inline-flex items-center gap-1 text-xs font-semibold underline underline-offset-4 py-1 text-[var(--text-primary)] cursor-pointer"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>{t.retry}</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}

            {loading && (
              <div className="flex items-start">
                <div className="rounded-xl px-3.5 py-2.5 bg-[var(--bg-surface-subtle)] border border-[var(--border-subtle)] text-xs text-[var(--text-muted)]">
                  {t.thinking}
                </div>
              </div>
            )}

            {messages.length === 1 && !loading && (
              <div className="pt-2 flex flex-wrap gap-2">
                {t.prompts.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => void sendPrompt(prompt)}
                    className="text-left text-xs font-medium px-3 py-2 rounded-lg border border-[var(--border-subtle)] hover:border-[var(--border-strong)] bg-[var(--bg-canvas)]/55 text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            )}
            <div ref={listEndRef} />
          </div>

          {/* Input bar */}
          <form
            onSubmit={handleSubmit}
            className="p-3 border-t border-[var(--border-subtle)] flex items-center gap-2"
          >
            {speechSupported && (
              <button
                type="button"
                onClick={handleToggleMic}
                aria-label={listening ? t.micStop : t.micStart}
                aria-pressed={listening}
                title={listening ? t.micStop : t.micStart}
                className={`w-10 h-11 rounded-lg border flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                  listening
                    ? 'bg-rose-500/20 border-rose-500/60 text-rose-500 dark:text-rose-300'
                    : 'bg-[var(--bg-canvas)]/70 border-[var(--border-strong)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              </button>
            )}
            <input
              ref={inputRef}
              type="text"
              maxLength={500}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={t.placeholder}
              aria-label={t.placeholder}
              className="flex-1 min-h-[42px] px-3.5 rounded-lg bg-[var(--bg-canvas)]/80 border border-[var(--border-strong)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              aria-label={t.send}
              className="btn-primary-gradient w-11 h-11 rounded-lg flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-50"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </section>
      )}
    </>
  );
}
