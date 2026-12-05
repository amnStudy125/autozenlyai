import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { projectsDir } from './jobs';

const MAX_EMAIL_LENGTH = 254;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

export function isValidEmail(raw: string): boolean {
  const email = normalizeEmail(raw);
  return email.length > 0 && email.length <= MAX_EMAIL_LENGTH && EMAIL_RE.test(email);
}

export function waitlistFilePath(): string {
  return resolve(
    /* turbopackIgnore: true */ process.env.AUTOZENLY_WAITLIST_FILE ??
      join(/* turbopackIgnore: true */ projectsDir(), 'waitlist.jsonl'),
  );
}

export type WaitlistEntry = {
  email: string;
  at: string;
  source?: string;
};

function readExistingEmails(filePath: string): Set<string> {
  const emails = new Set<string>();
  if (!existsSync(filePath)) return emails;
  try {
    const raw = readFileSync(filePath, 'utf8');
    for (const line of raw.split('\n')) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      try {
        const parsed = JSON.parse(trimmed) as { email?: unknown };
        if (typeof parsed.email === 'string') {
          emails.add(normalizeEmail(parsed.email));
        }
      } catch {
        // Ignore malformed lines so one bad row never breaks signups.
      }
    }
  } catch {
    // Ignore read errors.
  }
  return emails;
}

/** Saves a validated email to the local waitlist NDJSON file, deduplicating repeats. */
export function saveWaitlistEmail(
  rawEmail: string,
  source = 'homepage',
): { email: string; alreadyJoined: boolean } {
  const email = normalizeEmail(rawEmail);
  if (!isValidEmail(email)) {
    throw new Error('Please enter a valid email address.');
  }
  const filePath = waitlistFilePath();
  const existing = readExistingEmails(filePath);
  if (existing.has(email)) {
    return { email, alreadyJoined: true };
  }
  mkdirSync(dirname(filePath), { recursive: true });
  const entry: WaitlistEntry = {
    email,
    at: new Date().toISOString(),
    source: source.slice(0, 60),
  };
  appendFileSync(filePath, `${JSON.stringify(entry)}\n`, 'utf8');
  return { email, alreadyJoined: false };
}
