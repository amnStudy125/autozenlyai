import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  MemoryLiveUsageStore,
  MongoLiveUsageStore,
  maxLiveVideosPerDay,
  takeLiveVideo,
  usageDay,
} from '../lib/live-limit';

const USER = 'aaaaaaaaaaaaaaaaaaaaaaaa';
const OTHER = 'bbbbbbbbbbbbbbbbbbbbbbbb';
const DAY1 = new Date('2026-12-06T10:00:00Z');
const DAY2 = new Date('2026-12-07T00:00:01Z');

describe('maxLiveVideosPerDay', () => {
  it('defaults to 5 and reads AUTOZENLY_MAX_LIVE_VIDEOS_PER_DAY', () => {
    expect(maxLiveVideosPerDay({})).toBe(5);
    expect(maxLiveVideosPerDay({ AUTOZENLY_MAX_LIVE_VIDEOS_PER_DAY: '2' })).toBe(2);
    expect(maxLiveVideosPerDay({ AUTOZENLY_MAX_LIVE_VIDEOS_PER_DAY: '0' })).toBe(0);
    expect(maxLiveVideosPerDay({ AUTOZENLY_MAX_LIVE_VIDEOS_PER_DAY: 'lots' })).toBe(5);
    expect(maxLiveVideosPerDay({ AUTOZENLY_MAX_LIVE_VIDEOS_PER_DAY: '-1' })).toBe(5);
  });

  it('counts per UTC day', () => {
    expect(usageDay(DAY1)).toBe('2026-12-06');
    expect(usageDay(DAY2)).toBe('2026-12-07');
  });
});

describe('takeLiveVideo', () => {
  it('allows 5 live videos a day, then refuses with a clear message', async () => {
    const store = new MemoryLiveUsageStore();
    for (let i = 0; i < 5; i++) {
      expect((await takeLiveVideo(store, USER, 5, DAY1)).ok).toBe(true);
    }
    const sixth = await takeLiveVideo(store, USER, 5, DAY1);
    expect(sixth.ok).toBe(false);
    if (!sixth.ok) expect(sixth.message).toContain("today's 5 live videos");
    // A refused try is not counted: still refused, never over the cap.
    expect((await takeLiveVideo(store, USER, 5, DAY1)).ok).toBe(false);
  });

  it('keeps each user and each day separate', async () => {
    const store = new MemoryLiveUsageStore();
    for (let i = 0; i < 5; i++) await takeLiveVideo(store, USER, 5, DAY1);
    expect((await takeLiveVideo(store, OTHER, 5, DAY1)).ok).toBe(true);
    expect((await takeLiveVideo(store, USER, 5, DAY2)).ok).toBe(true);
  });

  it('gives a slot back once when the video could not be started', async () => {
    const store = new MemoryLiveUsageStore();
    let last: Awaited<ReturnType<typeof takeLiveVideo>> | null = null;
    for (let i = 0; i < 5; i++) last = await takeLiveVideo(store, USER, 5, DAY1);
    if (!last?.ok) throw new Error('expected a slot');
    await last.release();
    await last.release(); // twice gives back only one
    expect((await takeLiveVideo(store, USER, 5, DAY1)).ok).toBe(true);
    expect((await takeLiveVideo(store, USER, 5, DAY1)).ok).toBe(false);
  });

  it('refuses every live video when the limit is 0', async () => {
    expect((await takeLiveVideo(new MemoryLiveUsageStore(), USER, 0, DAY1)).ok).toBe(false);
  });
});

describe('MongoLiveUsageStore', () => {
  it('counts with one atomic upsert per user and day in usage_daily', async () => {
    let count = 0;
    const calls: { name: string; filter: Record<string, unknown>; update: unknown }[] = [];
    const col = {
      findOneAndUpdate: vi.fn(
        async (filter: Record<string, unknown>, update: unknown, _opts?: unknown) => {
          calls.push({ name: 'inc', filter, update });
          count += 1;
          return { liveVideos: count };
        },
      ),
      updateOne: vi.fn(async (filter: Record<string, unknown>, update: unknown) => {
        calls.push({ name: 'dec', filter, update });
        count -= 1;
      }),
    };
    const db = { collection: vi.fn(() => col) };
    const store = new MongoLiveUsageStore(db as never);
    for (let i = 0; i < 2; i++) expect((await takeLiveVideo(store, USER, 2, DAY1)).ok).toBe(true);
    expect((await takeLiveVideo(store, USER, 2, DAY1)).ok).toBe(false);
    expect(db.collection).toHaveBeenCalledWith('usage_daily');
    expect(String(calls[0]?.filter.userId)).toBe(USER);
    expect(calls[0]?.filter.date).toBe('2026-12-06');
    expect(col.findOneAndUpdate.mock.calls[0]?.[2]).toMatchObject({ upsert: true });
    // The refused third try was taken back again.
    expect(calls.at(-1)?.name).toBe('dec');
    expect(count).toBe(2);
  });
});

// The live run route: signed in, live mode on, database and video maker replaced by stand-ins.
const m = vi.hoisted(() => ({
  queueRun: vi.fn(async () => 'job-1'),
  failQueuedJob: vi.fn(async () => true),
  startWorkerJob: vi.fn(async () => {}),
}));
vi.mock('../auth', () => ({ auth: async () => ({ user: { email: 'aman@example.com' } }) }));
vi.mock('../lib/projects-db', async (orig) => ({
  ...(await orig<typeof import('../lib/projects-db')>()),
  dbEnabled: () => false,
  runner: () => 'worker',
  queueRun: m.queueRun,
  failQueuedJob: m.failQueuedJob,
}));
vi.mock('../lib/jobs', async (orig) => ({
  ...(await orig<typeof import('../lib/jobs')>()),
  writeProject: () => ({ slug: 'web-abc123-0a1b2c', pDir: '/p', files: {} }),
}));
vi.mock('../lib/ownership', () => ({ writeOwner: vi.fn() }));
vi.mock('../lib/cloud-worker', () => ({
  startWorkerJob: m.startWorkerJob,
  workerJobName: () => 'projects/p/locations/r/jobs/j',
}));

describe('POST /api/projects in live mode', () => {
  const storyboard = JSON.parse(
    readFileSync(join(__dirname, 'fixtures', 'storyboard.json'), 'utf8'),
  ) as { settings: unknown };
  const saved = { ...process.env };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.resetModules();
    (globalThis as { __azLiveUsage?: unknown }).__azLiveUsage = undefined;
    process.env = {
      ...saved,
      AUTOZENLY_ALLOWED_EMAILS: 'aman@example.com',
      AUTOZENLY_LIVE: '1',
      ELEVENLABS_API_KEY: 'test-key',
      DEEPGRAM_API_KEY: 'test-key',
      AUTOZENLY_MAX_VOICE_CHARS: '100000',
      AUTOZENLY_MAX_LIVE_VIDEOS_PER_DAY: '2',
    };
  });

  async function post(confirmLive = true) {
    const { POST } = await import('../app/api/projects/route');
    return POST(
      new Request('https://www.autozenlyai.com/api/projects', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'https://www.autozenlyai.com',
          Host: 'www.autozenlyai.com',
        },
        body: JSON.stringify({
          mode: 'topic',
          topic: 'How tea is made',
          settings: storyboard.settings,
          storyboard,
          confirmLive,
        }),
      }),
    );
  }

  it('lets a signed-in allowed user start live runs from the deployed site', async () => {
    const res = await post();
    expect(res.status).toBe(202);
    expect(await res.json()).toMatchObject({ live: true, queued: true });
  });

  it('still asks to confirm first, without counting the unconfirmed try', async () => {
    expect((await post(false)).status).toBe(409);
    expect((await post()).status).toBe(202);
    expect((await post()).status).toBe(202);
  });

  it('returns 429 with a clear message after the daily limit', async () => {
    expect((await post()).status).toBe(202);
    expect((await post()).status).toBe(202);
    const res = await post();
    expect(res.status).toBe(429);
    const body = await res.json();
    expect(body.error.code).toBe('LIVE_DAILY_LIMIT');
    expect(body.error.message).toContain("today's 2 live videos");
    expect(m.queueRun).toHaveBeenCalledTimes(2);
  });

  it('gives the slot back when the video maker could not be started', async () => {
    m.startWorkerJob.mockRejectedValueOnce(new Error('down'));
    expect((await post()).status).toBe(503);
    expect((await post()).status).toBe(202);
    expect((await post()).status).toBe(202);
    expect((await post()).status).toBe(429);
  });
});
