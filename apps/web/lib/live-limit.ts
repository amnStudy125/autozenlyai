import { COLLECTIONS, type Db, ObjectId } from '@autozenly/repo-mongo';

/**
 * Daily cap on live (paid) videos per user, AUTOZENLY_MAX_LIVE_VIDEOS_PER_DAY (default 5).
 * Counted per UTC day in MongoDB's `usage_daily` collection; without MONGODB_URI the count is
 * kept in this server's memory (and resets when it restarts).
 */

const DEFAULT_MAX_LIVE_VIDEOS = 5;

type Env = Record<string, string | undefined>;

export function maxLiveVideosPerDay(env: Env = process.env): number {
  const n = Number(env.AUTOZENLY_MAX_LIVE_VIDEOS_PER_DAY);
  return env.AUTOZENLY_MAX_LIVE_VIDEOS_PER_DAY?.trim() && Number.isFinite(n) && n >= 0
    ? Math.floor(n)
    : DEFAULT_MAX_LIVE_VIDEOS;
}

/** Today's date (UTC) as YYYY-MM-DD, the key the count is kept under. */
export function usageDay(now = new Date()): string {
  return now.toISOString().slice(0, 10);
}

/** Where the counts live: MongoDB, or memory when there is no database. */
export interface LiveUsageStore {
  /** Adds one to the user's count for the day and returns the new count. */
  increment(userId: string, day: string): Promise<number>;
  /** Takes one back (a slot that was not used after all). */
  decrement(userId: string, day: string): Promise<void>;
}

export class MongoLiveUsageStore implements LiveUsageStore {
  constructor(private readonly db: Db) {}

  private get col() {
    return this.db.collection<{
      userId: ObjectId;
      date: string;
      liveVideos: number;
      createdAt?: Date;
      updatedAt?: Date;
    }>(COLLECTIONS.usageDaily);
  }

  async increment(userId: string, day: string): Promise<number> {
    const now = new Date();
    // One atomic update per (user, day), so two clicks at once can't both slip under the cap.
    const doc = await this.col.findOneAndUpdate(
      { userId: new ObjectId(userId), date: day },
      { $inc: { liveVideos: 1 }, $set: { updatedAt: now }, $setOnInsert: { createdAt: now } },
      { upsert: true, returnDocument: 'after' },
    );
    return doc?.liveVideos ?? 1;
  }

  async decrement(userId: string, day: string): Promise<void> {
    await this.col.updateOne(
      { userId: new ObjectId(userId), date: day, liveVideos: { $gt: 0 } },
      { $inc: { liveVideos: -1 }, $set: { updatedAt: new Date() } },
    );
  }
}

export class MemoryLiveUsageStore implements LiveUsageStore {
  private readonly counts = new Map<string, number>();

  async increment(userId: string, day: string): Promise<number> {
    const key = `${userId}:${day}`;
    const n = (this.counts.get(key) ?? 0) + 1;
    this.counts.set(key, n);
    return n;
  }

  async decrement(userId: string, day: string): Promise<void> {
    const key = `${userId}:${day}`;
    const n = this.counts.get(key) ?? 0;
    if (n > 0) this.counts.set(key, n - 1);
  }
}

export type LiveSlot = { ok: true; release: () => Promise<void> } | { ok: false; message: string };

/**
 * Takes one of today's live videos for the user. When the cap is used up, nothing is counted
 * and the message says so. Call `release` if the video then could not be started.
 */
export async function takeLiveVideo(
  store: LiveUsageStore,
  userId: string,
  max = maxLiveVideosPerDay(),
  now = new Date(),
): Promise<LiveSlot> {
  const day = usageDay(now);
  const count = await store.increment(userId, day);
  if (count > max) {
    await store.decrement(userId, day);
    return {
      ok: false,
      message: `You've made today's ${max} live video${max === 1 ? '' : 's'}, the daily limit. You can make more tomorrow (the count resets at midnight UTC).`,
    };
  }
  let released = false;
  return {
    ok: true,
    release: async () => {
      if (released) return;
      released = true;
      await store.decrement(userId, day);
    },
  };
}

const g = globalThis as unknown as { __azLiveUsage?: MemoryLiveUsageStore };

/** The store for this server: MongoDB when a database is given, else memory. */
export function liveUsageStore(db: Db | null): LiveUsageStore {
  if (db) return new MongoLiveUsageStore(db);
  g.__azLiveUsage ??= new MemoryLiveUsageStore();
  return g.__azLiveUsage;
}
