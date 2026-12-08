'use client';

import { useState } from 'react';

export function WaitlistForm({
  source = 'homepage-cta',
  buttonLabel = 'Join the beta',
  placeholder = 'you@example.com',
  inputId = 'cta-email',
  successMessage = "You're on the beta list! We'll send your invite as soon as a spot opens.",
  alreadyMessage = "You're already on the beta list — we'll be in touch soon.",
}: {
  source?: string;
  buttonLabel?: string;
  placeholder?: string;
  inputId?: string;
  successMessage?: string;
  alreadyMessage?: string;
} = {}) {
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [status, setStatus] = useState<{ kind: 'ok' | 'error'; message: string } | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    const trimmed = email.trim();
    if (!trimmed) {
      setStatus({ kind: 'error', message: 'Please enter your email address.' });
      return;
    }
    setSubmitting(true);
    setStatus(null);
    try {
      const res = await fetch('/api/waitlist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: trimmed, source }),
      });
      const data = (await res.json()) as
        | { ok: true; alreadyJoined: boolean }
        | { error?: { message?: string } | null };
      if (!res.ok || !('ok' in data)) {
        const msg = !('ok' in data) ? data.error?.message : undefined;
        setStatus({ kind: 'error', message: msg ?? 'Could not submit right now. Try again.' });
        return;
      }
      setEmail('');
      setStatus({
        kind: 'ok',
        message: data.alreadyJoined ? alreadyMessage : successMessage,
      });
    } catch {
      setStatus({ kind: 'error', message: 'Could not reach the server. Please try again.' });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="col" style={{ gap: 10, maxWidth: 480 }}>
      <form className="row" style={{ gap: 8 }} onSubmit={onSubmit} noValidate>
        <label htmlFor={inputId} className="sr-only">
          Email address
        </label>
        <input
          id={inputId}
          type="email"
          autoComplete="email"
          placeholder={placeholder}
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            if (status) setStatus(null);
          }}
          disabled={submitting}
          required
        />
        <button type="submit" className="btn-accent" disabled={submitting}>
          {submitting ? 'Sending…' : buttonLabel}
        </button>
      </form>
      {status && (
        <p
          role={status.kind === 'error' ? 'alert' : 'status'}
          style={{
            fontSize: 14,
            lineHeight: 1.5,
            color: status.kind === 'error' ? '#fca5a5' : '#bbf7d0',
          }}
        >
          {status.message}
        </p>
      )}
    </div>
  );
}
