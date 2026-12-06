import { redirect } from 'next/navigation';
import { auth } from '../auth';
import { isAllowedEmail, normalizeEmail, userIdForEmail } from './allow-list';

/** The signed-in person, as the app uses them. */
export type AppUser = { id: string; email: string; name: string | null };

/**
 * The signed-in user, or null. The allow-list is checked again on every request, so removing
 * an email from AUTOZENLY_ALLOWED_EMAILS locks that person out at once, even mid-session.
 */
export async function currentUser(): Promise<AppUser | null> {
  const session = await auth();
  const email = session?.user?.email;
  if (!email || !isAllowedEmail(email)) return null;
  const normalized = normalizeEmail(email);
  return { id: userIdForEmail(normalized), email: normalized, name: session.user?.name ?? null };
}

export function unauthorized(): Response {
  return Response.json(
    { error: { code: 'UNAUTHORIZED', message: 'Sign in to continue.' } },
    { status: 401, headers: { 'Cache-Control': 'no-store' } },
  );
}

/** For API routes: the user, or a 401 JSON response to return. */
export async function requireApiUser(): Promise<{ user: AppUser } | { response: Response }> {
  const user = await currentUser();
  return user ? { user } : { response: unauthorized() };
}

/** For pages: the user, or a redirect to /signin. */
export async function requirePageUser(): Promise<AppUser> {
  const user = await currentUser();
  if (!user) redirect('/signin');
  return user;
}
