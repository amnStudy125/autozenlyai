import type { Storyboard } from '@autozenly/core';
import { type Db, ObjectId } from 'mongodb';
import { describe, expect, it, vi } from 'vitest';
import { COLLECTIONS, createMongoRepo, ensureSchema, SCHEMA_INDEXES } from '../src/index';

const sampleStoryboard: Storyboard = {
  title: 'How compound interest works',
  settings: {
    lengthSec: 30,
    tone: 'simple',
    level: 'beginner',
    templateId: 'clean-light',
    voiceId: 'brian',
    voiceModel: 'eleven_flash_v2_5',
    voiceSpeed: 1,
    musicMood: 'calm',
    captions: true,
  },
  scenes: [
    {
      id: 's1',
      role: 'hook',
      narration: 'Ever wondered how compound interest grows your money?',
      visual: { type: 'title_card', text: ['Compound interest'] },
      emphasis: [],
      estDurationSec: 5,
    },
    {
      id: 's2',
      role: 'body',
      narration: 'You earn interest on your original deposit.',
      visual: { type: 'big_statement', text: ['Step one'] },
      emphasis: [],
      estDurationSec: 5,
    },
    {
      id: 's3',
      role: 'body',
      narration: 'Then you earn interest on the interest itself.',
      visual: { type: 'big_statement', text: ['Step two'] },
      emphasis: [],
      estDurationSec: 5,
    },
    {
      id: 's4',
      role: 'body',
      narration: 'Over decades the curve bends sharply upward.',
      visual: { type: 'big_statement', text: ['Step three'] },
      emphasis: [],
      estDurationSec: 5,
    },
    {
      id: 's5',
      role: 'closing',
      narration: 'Start early and let time do the heavy lifting.',
      visual: { type: 'closing_cta', text: ['Start early'] },
      emphasis: [],
      estDurationSec: 5,
    },
  ],
  captionOverrides: [],
};

function makeMockDb(existingCollections: string[] = []) {
  const createdCollections: string[] = [];
  const modifiedCollections: string[] = [];
  const createdIndexes: { col: string; spec: unknown; options?: unknown }[] = [];
  const collections = new Map<string, Record<string, ReturnType<typeof vi.fn>>>();

  const getCol = (name: string) => {
    let c = collections.get(name);
    if (!c) {
      c = {
        createIndex: vi.fn(async (spec, options) => {
          createdIndexes.push({ col: name, spec, options });
          return 'idx';
        }),
        insertOne: vi.fn(async () => ({ insertedId: new ObjectId() })),
        findOne: vi.fn(async () => null),
        findOneAndUpdate: vi.fn(async () => null),
        updateOne: vi.fn(async () => ({ modifiedCount: 1 })),
        deleteMany: vi.fn(async () => ({ deletedCount: 0 })),
        countDocuments: vi.fn(async () => 0),
        find: vi.fn(() => ({
          sort: vi.fn().mockReturnThis(),
          limit: vi.fn().mockReturnThis(),
          toArray: vi.fn(async () => []),
        })),
      };
      collections.set(name, c);
    }
    return c;
  };

  const db = {
    listCollections: vi.fn(() => ({
      toArray: vi.fn(async () => existingCollections.map((name) => ({ name }))),
    })),
    createCollection: vi.fn(async (name: string) => {
      createdCollections.push(name);
      return getCol(name);
    }),
    command: vi.fn(async (cmd: { collMod?: string }) => {
      if (cmd.collMod) modifiedCollections.push(cmd.collMod);
      return { ok: 1 };
    }),
    collection: vi.fn((name: string) => getCol(name)),
  } as unknown as Db;

  return { db, createdCollections, modifiedCollections, createdIndexes, getCol };
}

describe('ensureSchema', () => {
  it('creates missing validated collections and all defined indexes', async () => {
    const { db, createdCollections, modifiedCollections, createdIndexes } = makeMockDb();
    await ensureSchema(db);

    expect(createdCollections).toEqual([COLLECTIONS.projects, COLLECTIONS.waitlist]);
    expect(modifiedCollections).toEqual([]);
    expect(createdIndexes).toHaveLength(SCHEMA_INDEXES.length);
  });

  it('uses collMod when validated collections already exist', async () => {
    const { db, createdCollections, modifiedCollections } = makeMockDb([
      COLLECTIONS.projects,
      COLLECTIONS.waitlist,
    ]);
    await ensureSchema(db);

    expect(createdCollections).toEqual([]);
    expect(modifiedCollections).toEqual([COLLECTIONS.projects, COLLECTIONS.waitlist]);
  });
});

describe('MongoProjectsRepo', () => {
  it('creates a project with initial version snapshot and trims versions beyond 20', async () => {
    const { db, getCol } = makeMockDb();
    const repo = createMongoRepo(db);
    const userId = new ObjectId();

    const proj = await repo.projects.create({
      userId,
      title: sampleStoryboard.title,
      input: { mode: 'topic', topic: sampleStoryboard.title },
      storyboard: sampleStoryboard,
    });
    expect(proj.version).toBe(1);
    expect(getCol(COLLECTIONS.projects).insertOne).toHaveBeenCalledTimes(1);
    expect(getCol(COLLECTIONS.projectVersions).insertOne).toHaveBeenCalledTimes(1);

    // Simulate updating to version 22 so versions <= 2 are trimmed
    getCol(COLLECTIONS.projects).findOneAndUpdate?.mockResolvedValueOnce({
      ...proj,
      version: 22,
    });
    const updated = await repo.projects.updateStoryboard(
      proj._id,
      userId,
      sampleStoryboard,
      'Made hook punchier',
    );
    expect(updated?.version).toBe(22);
    expect(getCol(COLLECTIONS.projectVersions).deleteMany).toHaveBeenCalledWith({
      projectId: proj._id,
      version: { $lte: 2 },
    });
  });
});

describe('MongoJobsRepo', () => {
  it('enqueues a job and acquires/heartbeats a worker lease', async () => {
    const { db, getCol } = makeMockDb();
    const repo = createMongoRepo(db);
    const job = await repo.jobs.enqueue({
      runId: new ObjectId(),
      projectId: new ObjectId(),
      userId: new ObjectId(),
      type: 'render',
      inputHash: 'hash123',
    });
    expect(job.status).toBe('queued');

    getCol(COLLECTIONS.jobs).findOneAndUpdate?.mockResolvedValueOnce({
      ...job,
      status: 'running',
      attempt: 1,
      lease: { owner: 'worker-1', until: new Date(Date.now() + 60_000) },
    });
    const claimed = await repo.jobs.acquireLease(job._id, 'worker-1', 60_000);
    expect(claimed?.status).toBe('running');
    expect(claimed?.lease?.owner).toBe('worker-1');

    const ok = await repo.jobs.heartbeat(job._id, 'worker-1', 60_000, 0.5);
    expect(ok).toBe(true);
  });

  it('markUploadRetried turns only a failed upload job into succeeded', async () => {
    const { db, getCol } = makeMockDb();
    const repo = createMongoRepo(db);
    const col = getCol(COLLECTIONS.jobs);
    const base = {
      _id: new ObjectId(),
      status: 'failed',
      result: null,
      error: { code: 'UPLOAD_FAILED', message: 'saving failed', retryable: true },
    };
    col.findOne?.mockResolvedValueOnce(base);
    const ok = await repo.jobs.markUploadRetried('web-abc123-0a1b2c', { video: 'gs://b/v.mp4' });
    expect(ok).toBe(true);
    const [filter, update] = col.updateOne?.mock.calls.at(-1) ?? [];
    expect(filter).toMatchObject({
      _id: base._id,
      status: 'failed',
      'error.code': 'UPLOAD_FAILED',
    });
    expect(update.$set).toMatchObject({
      status: 'succeeded',
      error: null,
      result: { slug: 'web-abc123-0a1b2c', video: 'gs://b/v.mp4' },
    });

    col.updateOne?.mockClear();
    col.findOne?.mockResolvedValueOnce({
      ...base,
      error: { code: 'STEP_FAILED', message: 'x', retryable: true },
    });
    expect(await repo.jobs.markUploadRetried('web-abc123-0a1b2c', {})).toBe(false);
    col.findOne?.mockResolvedValueOnce({ ...base, status: 'succeeded', error: null });
    expect(await repo.jobs.markUploadRetried('web-abc123-0a1b2c', {})).toBe(false);
    expect(await repo.jobs.markUploadRetried('web-abc123-0a1b2c', {})).toBe(false);
    expect(col.updateOne).not.toHaveBeenCalled();
  });

  it('failQueued fails only a job that is still queued', async () => {
    const { db, getCol } = makeMockDb();
    const repo = createMongoRepo(db);
    const id = new ObjectId();
    const error = { code: 'WORKER_START_FAILED', message: 'x', retryable: true };
    await repo.jobs.failQueued(id, error);
    const [filter, update] = getCol(COLLECTIONS.jobs).updateOne?.mock.calls.at(-1) ?? [];
    expect(filter).toEqual({ _id: id, status: 'queued' });
    expect(update.$set).toMatchObject({ status: 'failed', error, lease: null });
  });

  it('claimNext takes the oldest queued or expired job', async () => {
    const { db, getCol } = makeMockDb();
    const repo = createMongoRepo(db);
    const now = new Date('2026-11-30T00:00:00Z');
    await repo.jobs.claimNext('worker-1', 30_000, now);
    const call = getCol(COLLECTIONS.jobs).findOneAndUpdate?.mock.calls.at(-1);
    expect(call?.[0]).toEqual({
      $or: [{ status: 'queued' }, { status: 'running', 'lease.until': { $lte: now } }],
      $expr: { $lt: ['$attempt', '$maxAttempts'] },
    });
    expect(call?.[1]).toMatchObject({
      $set: {
        status: 'running',
        lease: { owner: 'worker-1', until: new Date(now.getTime() + 30_000) },
      },
      $inc: { attempt: 1 },
    });
    expect(call?.[2]).toMatchObject({ sort: { queuedAt: 1 } });

    await repo.jobs.claimNext('worker-1', 30_000, now, ['plan', 'voice']);
    const typed = getCol(COLLECTIONS.jobs).findOneAndUpdate?.mock.calls.at(-1);
    expect(typed?.[0]).toMatchObject({ type: { $in: ['plan', 'voice'] } });
  });
});

describe('MongoWaitlistRepo', () => {
  it('normalizes email and handles duplicate key races cleanly', async () => {
    const { db, getCol } = makeMockDb();
    const repo = createMongoRepo(db);

    const first = await repo.waitlist.add('  Aman@Example.COM ', 'homepage');
    expect(first).toEqual({ email: 'aman@example.com', alreadyJoined: false });

    getCol(COLLECTIONS.waitlist).insertOne?.mockRejectedValueOnce({ code: 11000 });
    const dup = await repo.waitlist.add('aman@example.com', 'homepage');
    expect(dup).toEqual({ email: 'aman@example.com', alreadyJoined: true });
  });
});
