import { type Collection, type Db, ObjectId } from 'mongodb';
import { COLLECTIONS, type JobDoc, type JobType } from './collections';

export class MongoJobsRepo {
  private readonly col: Collection<JobDoc>;

  constructor(db: Db) {
    this.col = db.collection<JobDoc>(COLLECTIONS.jobs);
  }

  async enqueue(input: {
    runId: ObjectId;
    projectId: ObjectId;
    userId: ObjectId;
    type: JobType;
    sceneId?: string | null;
    inputHash: string;
    maxAttempts?: number;
    payload?: Record<string, unknown> | null;
    now?: Date;
  }): Promise<JobDoc> {
    const now = input.now ?? new Date();
    const doc: JobDoc = {
      _id: new ObjectId(),
      runId: input.runId,
      projectId: input.projectId,
      userId: input.userId,
      type: input.type,
      sceneId: input.sceneId ?? null,
      inputHash: input.inputHash,
      status: 'queued',
      attempt: 0,
      maxAttempts: input.maxAttempts ?? 3,
      lease: null,
      progress: 0,
      payload: input.payload ?? null,
      result: null,
      error: null,
      queuedAt: now,
      startedAt: null,
      finishedAt: null,
    };
    await this.col.insertOne(doc);
    return doc;
  }

  /** The newest job for a local project folder (payload.slug). */
  async latestForSlug(slug: string): Promise<JobDoc | null> {
    return this.col.findOne({ 'payload.slug': slug }, { sort: { queuedAt: -1 } });
  }

  async getById(jobId: ObjectId): Promise<JobDoc | null> {
    return this.col.findOne({ _id: jobId });
  }

  /** Atomically claims a queued job (or expired running lease) for a Cloud Run worker. */
  async acquireLease(
    jobId: ObjectId,
    owner: string,
    leaseMs: number,
    now = new Date(),
  ): Promise<JobDoc | null> {
    const until = new Date(now.getTime() + leaseMs);
    return this.col.findOneAndUpdate(
      {
        _id: jobId,
        $or: [{ status: 'queued' }, { status: 'running', 'lease.until': { $lte: now } }],
      },
      {
        $set: {
          status: 'running',
          lease: { owner, until },
          startedAt: now,
        },
        $inc: { attempt: 1 },
      },
      { returnDocument: 'after' },
    );
  }

  /**
   * Atomically claims the oldest queued job (or a running job whose lease ran out),
   * for workers that poll instead of receiving a job id. Only jobs of the given types
   * are claimed, and never a job that has used all its attempts.
   */
  async claimNext(
    owner: string,
    leaseMs: number,
    now = new Date(),
    types?: JobType[],
  ): Promise<JobDoc | null> {
    const until = new Date(now.getTime() + leaseMs);
    return this.col.findOneAndUpdate(
      {
        $or: [{ status: 'queued' }, { status: 'running', 'lease.until': { $lte: now } }],
        $expr: { $lt: ['$attempt', '$maxAttempts'] },
        ...(types ? { type: { $in: types } } : {}),
      },
      {
        $set: { status: 'running', lease: { owner, until }, startedAt: now },
        $inc: { attempt: 1 },
      },
      { sort: { queuedAt: 1 }, returnDocument: 'after' },
    );
  }

  async heartbeat(
    jobId: ObjectId,
    owner: string,
    leaseMs: number,
    progress?: number,
    now = new Date(),
  ): Promise<boolean> {
    const until = new Date(now.getTime() + leaseMs);
    const res = await this.col.updateOne(
      { _id: jobId, status: 'running', 'lease.owner': owner },
      {
        $set: {
          'lease.until': until,
          ...(progress !== undefined ? { progress } : {}),
        },
      },
    );
    return res.modifiedCount > 0;
  }

  async markSucceeded(
    jobId: ObjectId,
    owner: string,
    result?: Record<string, unknown>,
    now = new Date(),
  ): Promise<boolean> {
    const res = await this.col.updateOne(
      { _id: jobId, status: 'running', 'lease.owner': owner },
      {
        $set: {
          status: 'succeeded',
          progress: 1,
          result: result ?? null,
          lease: null,
          finishedAt: now,
        },
      },
    );
    return res.modifiedCount > 0;
  }

  /**
   * After `pnpm worker upload <slug>` saved the video again: turns the newest job for that
   * project from failed (UPLOAD_FAILED) into succeeded with the new result. Other jobs are
   * left alone. Returns whether a job was updated.
   */
  async markUploadRetried(
    slug: string,
    result: Record<string, unknown>,
    now = new Date(),
  ): Promise<boolean> {
    const latest = await this.latestForSlug(slug);
    if (latest?.status !== 'failed' || latest.error?.code !== 'UPLOAD_FAILED') {
      return false;
    }
    const res = await this.col.updateOne(
      { _id: latest._id, status: 'failed', 'error.code': 'UPLOAD_FAILED' },
      {
        $set: {
          status: 'succeeded',
          progress: 1,
          result: { ...(latest.result ?? {}), slug, ...result },
          error: null,
          finishedAt: now,
        },
      },
    );
    return res.modifiedCount > 0;
  }

  /**
   * Fails a job no worker has taken yet (e.g. the cloud worker could not be started), so it
   * doesn't wait in the queue forever. A job a worker already claimed is left alone.
   */
  async failQueued(
    jobId: ObjectId,
    error: { code: string; message: string; retryable: boolean },
    now = new Date(),
  ): Promise<boolean> {
    const res = await this.col.updateOne(
      { _id: jobId, status: 'queued' },
      { $set: { status: 'failed', error, lease: null, finishedAt: now } },
    );
    return res.modifiedCount > 0;
  }

  async markFailed(
    jobId: ObjectId,
    owner: string,
    error: { code: string; message: string; retryable: boolean },
    now = new Date(),
  ): Promise<boolean> {
    const res = await this.col.updateOne(
      { _id: jobId, status: 'running', 'lease.owner': owner },
      {
        $set: {
          status: 'failed',
          error,
          lease: null,
          finishedAt: now,
        },
      },
    );
    return res.modifiedCount > 0;
  }

  async findExpiredLeases(now = new Date(), limit = 50): Promise<JobDoc[]> {
    return this.col
      .find({ status: 'running', 'lease.until': { $lte: now } })
      .limit(limit)
      .toArray();
  }
}
