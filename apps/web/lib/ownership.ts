import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { isSlug, projectsDir } from './jobs';
import { ownerOfSlug } from './projects-db';

/**
 * Each project belongs to the user who started it. The owner is written into the project folder
 * (owner.json) and onto its database records, so a user can only see their own projects.
 */

const OWNER_FILE = 'owner.json';

function ownerFile(slug: string): string {
  return join(/* turbopackIgnore: true */ projectsDir(), slug, OWNER_FILE);
}

/** Records who started a project, in its folder. */
export function writeOwner(slug: string, userId: string): void {
  writeFileSync(ownerFile(slug), `${JSON.stringify({ userId })}\n`);
}

/** The owner recorded in a project folder, or null when there is none. */
export function readOwner(slug: string): string | null {
  const file = ownerFile(slug);
  if (!existsSync(file)) return null;
  try {
    const parsed = JSON.parse(readFileSync(file, 'utf8')) as { userId?: unknown };
    return typeof parsed.userId === 'string' ? parsed.userId : null;
  } catch {
    return null;
  }
}

/**
 * True when the user owns the project. Projects with no owner on record (made before sign-in
 * existed) belong to nobody, so they are hidden. Throws when the database can't be reached.
 */
export async function ownsProject(slug: string, userId: string): Promise<boolean> {
  if (!isSlug(slug)) return false;
  const owner = readOwner(slug) ?? (await ownerOfSlug(slug));
  return owner === userId;
}
