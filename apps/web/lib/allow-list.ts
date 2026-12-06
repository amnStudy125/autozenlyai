import { createHash } from 'node:crypto';

/**
 * Private beta: only the Google accounts listed in AUTOZENLY_ALLOWED_EMAILS (comma separated)
 * may sign in. An empty or missing list lets nobody in.
 */

type Env = Record<string, string | undefined>;

export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

/** The allowed emails, lower-cased, blanks dropped. */
export function allowedEmails(env: Env = process.env): Set<string> {
  return new Set(
    (env.AUTOZENLY_ALLOWED_EMAILS ?? '')
      .split(',')
      .map(normalizeEmail)
      .filter((e) => e.length > 0),
  );
}

export function isAllowedEmail(email: string | null | undefined, env: Env = process.env): boolean {
  if (!email) return false;
  const normalized = normalizeEmail(email);
  return normalized.length > 0 && allowedEmails(env).has(normalized);
}

/**
 * A stable user id (24 hex characters, usable as a MongoDB ObjectId) for an email, so the same
 * Google account always owns the same projects, with or without a database.
 */
export function userIdForEmail(email: string): string {
  return createHash('sha256').update(normalizeEmail(email)).digest('hex').slice(0, 24);
}

/** Where people go when their Google account is not on the beta list. */
export const NOT_ALLOWED_REDIRECT = '/waitlist?from=signin';

/**
 * The sign-in decision: true lets the person in, a path sends them there instead, false refuses.
 * Only Google accounts with a verified email on the allow-list get in.
 */
export function signInDecision(
  provider: string | undefined,
  profile: { email?: string | null; email_verified?: unknown } | undefined,
  env: Env = process.env,
): true | false | string {
  if (provider !== 'google') return false;
  if (profile?.email_verified !== true || !isAllowedEmail(profile.email, env)) {
    return NOT_ALLOWED_REDIRECT;
  }
  return true;
}
