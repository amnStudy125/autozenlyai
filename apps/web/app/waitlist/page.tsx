import type { Metadata } from 'next';
import { WaitlistForm } from '../waitlist-form';
import '../auth-pages.css';

export const metadata: Metadata = {
  title: 'Private beta · AutoZenly',
  robots: { index: false, follow: false },
};

/** Where people land when their Google account is not on the beta list. */
export default async function WaitlistPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string | string[] }>;
}) {
  const { from } = await searchParams;
  const fromSignIn = (Array.isArray(from) ? from[0] : from) === 'signin';
  return (
    <main className="auth-page">
      <div className="card col auth-card">
        <a href="/" className="eyebrow">
          AutoZenly
        </a>
        <h1>AutoZenly is in private beta</h1>
        <p className="muted">
          {fromSignIn ? "That Google account isn't on the beta list yet. " : ''}
          Join the waitlist and we&apos;ll send your invite as soon as a spot opens.
        </p>
        <WaitlistForm />
        <p className="muted" style={{ fontSize: 13 }}>
          Already invited? <a href="/signin">Sign in</a>.
        </p>
      </div>
    </main>
  );
}
