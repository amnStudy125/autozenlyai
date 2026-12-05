'use client';

import { useState } from 'react';

export function WaitlistForm() {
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
        body: JSON.stringify({ email: trimmed, source: 'homepage-cta' }),
      });
      const data = (await res.json()) as
        | { ok: true; alreadyJoined: boolean }
        | { error?: { message?: string } | null };
      if (!res.ok || !('ok' in data)) {
        const msg = !('ok' in data) ? data.error?.message : undefined;
        setStatus({ kind: 'error', message: msg ?? 'Could not join the waitlist. Try again.' });
        return;
      }
      setEmail('');
      setStatus({
        kind: 'ok',
        message: data.alreadyJoined
          ? "You're already on the beta list — we'll be in touch soon."
          : "You're on the beta list! We'll send your invite as soon as a spot opens.",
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
        <label htmlFor="cta-email" className="sr-only">
          Email address
        </label>
        <input
          id="cta-email"
          type="email"
          autoComplete="email"
          placeholder="you@example.com"
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            if (status) setStatus(null);
          }}
          disabled={submitting}
          required
        />
        <button type="submit" className="btn-accent" disabled={submitting}>
          {submitting ? 'Joining…' : 'Join the beta'}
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
