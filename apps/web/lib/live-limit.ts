import { COLLECTIONS, type Db, ObjectId } from '@autozenly/repo-mongo';

/**
 * Daily per-user caps on things that spend real credits, counted per UTC day in MongoDB's
 * `usage_daily` collection (one document per user and day, one field per kind):
 * - live videos: AUTOZENLY_MAX_LIVE_VIDEOS_PER_DAY (default 5)
 * - live script writing (plan and revise): AUTOZENLY_MAX_PLANS_PER_DAY (default 20)
 * Without a database the counts are kept in this server's memory, but only in local development:
 * on Vercel or in production that would reset on every instance, so those requests are refused.
 */

const DEFAULT_MAX_LIVE_VIDEOS = 5;
const DEFAULT_MAX_PLANS = 20;

type Env = Record<string, string | undefined>;

/** What is counted: a field on the user's `usage_daily` document. */
export type UsageKind = 'liveVideos' | 'plans';

function readLimit(raw: string | undefined, fallback: number): number {
  const n = Number(raw);
  return raw?.trim() && Number.isFinite(n) && n >= 0 ? Math.floor(n) : fallback;
}

export function maxLiveVideosPerDay(env: Env = process.env): number {
  return readLimit(env.AUTOZENLY_MAX_LIVE_VIDEOS_PER_DAY, DEFAULT_MAX_LIVE_VIDEOS);
}

export function maxPlansPerDay(env: Env = process.env): number {
  return readLimit(env.AUTOZENLY_MAX_PLANS_PER_DAY, DEFAULT_MAX_PLANS);
}

/** Today's date (UTC) as YYYY-MM-DD, the key the counts are kept under. */
export function usageDay(now = new Date()): string {
  return now.toISOString().slice(0, 10);
}

/** Where the counts live: MongoDB, or memory in local development. */
export interface UsageStore {
  /** Adds one to the user's count of `kind` for the day and returns the new count. */
  increment(userId: string, day: string, kind: UsageKind): Promise<number>;
  /** Takes one back (a slot that was not used after all). */
  decrement(userId: string, day: string, kind: UsageKind): Promise<void>;
}

type UsageDoc = {
  userId: ObjectId;
  date: string;
  liveVideos?: number;
  plans?: number;
  createdAt?: Date;
  updatedAt?: Date;
};

export class MongoUsageStore implements UsageStore {
  constructor(private readonly db: Db) {}

  private get col() {
    return this.db.collection<UsageDoc>(COLLECTIONS.usageDaily);
  }

  async increment(userId: string, day: string, kind: UsageKind): Promise<number> {
    const now = new Date();
    // One atomic update per (user, day), so two clicks at once can't both slip under the cap.
    const doc = await this.col.findOneAndUpdate(
      { userId: new ObjectId(userId), date: day },
      { $inc: { [kind]: 1 }, $set: { updatedAt: now }, $setOnInsert: { createdAt: now } },
      { upsert: true, returnDocument: 'after' },
    );
    return doc?.[kind] ?? 1;
  }

  async decrement(userId: string, day: string, kind: UsageKind): Promise<void> {
    await this.col.updateOne(
      { userId: new ObjectId(userId), date: day, [kind]: { $gt: 0 } },
      { $inc: { [kind]: -1 }, $set: { updatedAt: new Date() } },
    );
  }
}

export class MemoryUsageStore implements UsageStore {
  private readonly counts = new Map<string, number>();

  async increment(userId: string, day: string, kind: UsageKind): Promise<number> {
    const key = `${userId}:${day}:${kind}`;
    const n = (this.counts.get(key) ?? 0) + 1;
    this.counts.set(key, n);
    return n;
  }

  async decrement(userId: string, day: string, kind: UsageKind): Promise<void> {
    const key = `${userId}:${day}:${kind}`;
    const n = this.counts.get(key) ?? 0;
    if (n > 0) this.counts.set(key, n - 1);
  }
}

/** True on Vercel or in a production build, where an in-memory count can't be trusted. */
export function isHostedEnv(env: Env = process.env): boolean {
  return Boolean(env.VERCEL?.trim()) || env.NODE_ENV === 'production';
}

const g = globalThis as unknown as { __azUsage?: MemoryUsageStore };

/**
 * The store for this server: MongoDB when a database is given; memory in local development;
 * null on Vercel or in production without a database (the caller must refuse the request).
 */
export function usageStore(db: Db | null, env: Env = process.env): UsageStore | null {
  if (db) return new MongoUsageStore(db);
  if (isHostedEnv(env)) return null;
  g.__azUsage ??= new MemoryUsageStore();
  return g.__azUsage;
}

/** Codes and messages for when the daily limit can't be checked (no database when hosted). */
export const LIVE_LIMIT_UNAVAILABLE = 'LIVE_LIMIT_UNAVAILABLE';
export const PLAN_LIMIT_UNAVAILABLE = 'PLAN_LIMIT_UNAVAILABLE';
export const LIVE_LIMIT_UNAVAILABLE_MESSAGE =
  "Live videos are turned off because the daily limit can't be checked: the database is not set up (MONGODB_URI).";
export const PLAN_LIMIT_UNAVAILABLE_MESSAGE =
  "Live script writing is turned off because the daily limit can't be checked: the database is not set up (MONGODB_URI).";

export type Slot = { ok: true; release: () => Promise<void> } | { ok: false; message: string };

/**
 * Takes one of today's slots of `kind` for the user. When the cap is used up, nothing is counted
 * and `message` explains. Call `release` if the slot was not used after all.
 */
async function takeSlot(
  store: UsageStore,
  userId: string,
  kind: UsageKind,
  max: number,
  now: Date,
  message: string,
): Promise<Slot> {
  const day = usageDay(now);
  const count = await store.increment(userId, day, kind);
  if (count > max) {
    await store.decrement(userId, day, kind);
    return { ok: false, message };
  }
  let released = false;
  return {
    ok: true,
    release: async () => {
      if (released) return;
      released = true;
      await store.decrement(userId, day, kind);
    },
  };
}

const RESET = 'You can make more tomorrow (the count resets at midnight UTC).';

/** One of today's live videos (default 5 per user). */
export function takeLiveVideo(
  store: UsageStore,
  userId: string,
  max = maxLiveVideosPerDay(),
  now = new Date(),
): Promise<Slot> {
  return takeSlot(
    store,
    userId,
    'liveVideos',
    max,
    now,
    `You've made today's ${max} live video${max === 1 ? '' : 's'}, the daily limit. ${RESET}`,
  );
}

/** One of today's live script requests, a plan or a revision (default 20 per user). */
export function takePlan(
  store: UsageStore,
  userId: string,
  max = maxPlansPerDay(),
  now = new Date(),
): Promise<Slot> {
  return takeSlot(
    store,
    userId,
    'plans',
    max,
    now,
    `You've used today's ${max} live script request${max === 1 ? '' : 's'} (storyboards and revisions), the daily limit. ${RESET}`,
  );
}
