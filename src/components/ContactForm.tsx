import { FormEvent, useEffect, useRef, useState } from 'react';
import { Check, Send } from 'lucide-react';
import { Language } from '../data/types';
import { COPY } from '../data/translations';

interface ContactFormProps {
  language: Language;
  draftMessage?: { id: number; text: string } | null;
}

type SubmitState = 'idle' | 'loading' | 'sent' | 'error';

export function ContactForm({ language, draftMessage }: ContactFormProps) {
  const t = COPY[language].contact;
  const mountedAtRef = useRef<number>(Date.now());
  const messageInputRef = useRef<HTMLTextAreaElement>(null);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [website, setWebsite] = useState(''); // Honeypot anti-spam
  const [status, setStatus] = useState<SubmitState>('idle');
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (!draftMessage || !draftMessage.text.trim()) return;
    setMessage(draftMessage.text.slice(0, 2000));
    setStatus('idle');
    setFeedback(null);
    const timer = window.setTimeout(() => {
      messageInputRef.current?.focus();
    }, 350);
    return () => window.clearTimeout(timer);
  }, [draftMessage]);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFeedback(null);

    const trimmedName = name.trim();
    const trimmedEmail = email.trim();
    const trimmedMessage = message.trim();

    if (!trimmedName || !trimmedEmail || !trimmedMessage) {
      setStatus('error');
      setFeedback(t.errors.required);
      return;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
    if (!emailRegex.test(trimmedEmail)) {
      setStatus('error');
      setFeedback(t.errors.invalidEmail);
      return;
    }

    if (trimmedMessage.length < 10) {
      setStatus('error');
      setFeedback(t.errors.tooShort);
      return;
    }

    setStatus('loading');

    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 15_000);
    try {
      const response = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          name: trimmedName,
          email: trimmedEmail,
          message: trimmedMessage,
          website,
          language,
          elapsedMs: Date.now() - mountedAtRef.current,
        }),
      });

      const payload = (await response.json().catch(() => null)) as
        | { ok?: boolean; code?: string }
        | null;

      if (!response.ok || !payload?.ok) {
        setStatus('error');
        if (response.status === 429 || payload?.code === 'RATE_LIMITED') {
          setFeedback(t.errors.rateLimited);
        } else if (payload?.code === 'INVALID_EMAIL') {
          setFeedback(t.errors.invalidEmail);
        } else if (payload?.code === 'TOO_SHORT') {
          setFeedback(t.errors.tooShort);
        } else if (payload?.code === 'REQUIRED') {
          setFeedback(t.errors.required);
        } else {
          setFeedback(t.errors.generic);
        }
        return;
      }

      setStatus('sent');
      setFeedback(t.successMessage);
      setName('');
      setEmail('');
      setMessage('');
      setWebsite('');
      mountedAtRef.current = Date.now();
    } catch {
      setStatus('error');
      setFeedback(t.errors.generic);
    } finally {
      window.clearTimeout(timeoutId);
    }
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-5">
      {/* Anti-spam honeypot field hidden from human users */}
      <div className="sr-only" aria-hidden="true">
        <label htmlFor="contact-website">{t.honeypotLabel}</label>
        <input
          id="contact-website"
          name="website"
          type="text"
          tabIndex={-1}
          autoComplete="off"
          value={website}
          onChange={(e) => setWebsite(e.target.value)}
        />
      </div>

      <div>
        <label htmlFor="contact-name" className="block text-sm font-medium text-[var(--text-primary)] mb-2">
          {t.nameLabel}
        </label>
        <input
          id="contact-name"
          name="name"
          type="text"
          required
          maxLength={100}
          autoComplete="name"
          placeholder={t.namePlaceholder}
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            if (status === 'sent' || status === 'error') {
              setStatus('idle');
              setFeedback(null);
            }
          }}
          className="w-full min-h-[46px] px-4 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-strong)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] transition-colors"
        />
      </div>

      <div>
        <label htmlFor="contact-email" className="block text-sm font-medium text-[var(--text-primary)] mb-2">
          {t.emailLabel}
        </label>
        <input
          id="contact-email"
          name="email"
          type="email"
          required
          maxLength={160}
          autoComplete="email"
          placeholder={t.emailPlaceholder}
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            if (status === 'sent' || status === 'error') {
              setStatus('idle');
              setFeedback(null);
            }
          }}
          className="w-full min-h-[46px] px-4 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-strong)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] transition-colors"
        />
      </div>

      <div>
        <label htmlFor="contact-message" className="block text-sm font-medium text-[var(--text-primary)] mb-2">
          {t.messageLabel}
        </label>
        <textarea
          ref={messageInputRef}
          id="contact-message"
          name="message"
          required
          rows={5}
          maxLength={2000}
          placeholder={t.messagePlaceholder}
          value={message}
          onChange={(e) => {
            setMessage(e.target.value);
            if (status === 'sent' || status === 'error') {
              setStatus('idle');
              setFeedback(null);
            }
          }}
          className="w-full px-4 py-3 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-strong)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] transition-colors resize-y"
        />
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-1">
        <button
          type="submit"
          disabled={status === 'loading'}
          className="btn-primary-gradient min-h-[46px] px-6 rounded-lg font-semibold text-sm inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-70 whitespace-nowrap"
        >
          {status === 'sent' ? (
            <>
              <Check className="w-4 h-4" />
              <span>{t.submitSent}</span>
            </>
          ) : status === 'loading' ? (
            <span>{t.submitLoading}</span>
          ) : (
            <>
              <span>{t.submitIdle}</span>
              <Send className="w-4 h-4" />
            </>
          )}
        </button>
        <p className="text-xs text-[var(--text-muted)] max-w-[34ch] leading-relaxed">
          {t.privacyNote}
        </p>
      </div>

      {feedback && (
        <p
          role={status === 'error' ? 'alert' : 'status'}
          aria-live="polite"
          className={`text-sm font-medium pt-2 ${
            status === 'error'
              ? 'text-rose-700 dark:text-rose-300'
              : 'text-[var(--text-primary)]'
          }`}
        >
          {feedback}
        </p>
      )}
    </form>
  );
}
