import { COLLECTIONS, ObjectId } from '@autozenly/repo-mongo';
import { normalizeEmail, userIdForEmail } from './allow-list';
import { database } from './projects-db';

/**
 * Notes each sign-in in the `users` collection (when MONGODB_URI is set). Best effort: a slow
 * or stopped database never blocks signing in, since sessions don't depend on it.
 */
export async function recordSignIn(rawEmail: string, name: string | null): Promise<void> {
  try {
    const db = await database();
    if (!db) return;
    const email = normalizeEmail(rawEmail);
    const now = new Date();
    await db
      .collection(COLLECTIONS.users)
      .updateOne(
        { _id: new ObjectId(userIdForEmail(email)) },
        { $set: { email, name, lastSignInAt: now }, $setOnInsert: { createdAt: now } },
        { upsert: true },
      );
  } catch (err) {
    console.error('[auth] could not record the sign-in:', err instanceof Error ? err.message : err);
  }
}
