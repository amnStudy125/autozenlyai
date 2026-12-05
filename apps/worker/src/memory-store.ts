import type { JobDoc, JobType } from '@autozenly/repo-mongo';
import { ObjectId } from 'mongodb';
import type { JobError, JobStore } from './store';

/** In-memory job store with the same rules as `MongoJobsRepo` (owner checks, lease expiry). */
export class MemoryJobStore implements JobStore {
  readonly jobs: JobDoc[] = [];

  add(type: JobType, now = new Date()): JobDoc {
    const doc: JobDoc = {
      _id: new ObjectId(),
      runId: new ObjectId(),
      projectId: new ObjectId(),
      userId: new ObjectId(),
      type,
      sceneId: null,
      inputHash: `test-${this.jobs.length}`,
      status: 'queued',
      attempt: 0,
      maxAttempts: 3,
      lease: null,
      progress: 0,
      result: null,
      error: null,
      queuedAt: now,
      startedAt: null,
      finishedAt: null,
    };
    this.jobs.push(doc);
    return doc;
  }

  get(id: ObjectId): JobDoc | undefined {
    return this.jobs.find((j) => j._id.equals(id));
  }

  private owned(id: ObjectId, owner: string): JobDoc | undefined {
    const job = this.get(id);
    return job && job.status === 'running' && job.lease?.owner === owner ? job : undefined;
  }

  async claimNext(
    owner: string,
    leaseMs: number,
    now = new Date(),
    types?: JobType[],
  ): Promise<JobDoc | null> {
    const job = [...this.jobs]
      .sort((a, b) => a.queuedAt.getTime() - b.queuedAt.getTime())
      .find(
        (j) =>
          (j.status === 'queued' ||
            (j.status === 'running' && j.lease && j.lease.until.getTime() <= now.getTime())) &&
          j.attempt < j.maxAttempts &&
          (!types || types.includes(j.type)),
      );
    if (!job) return null;
    job.status = 'running';
    job.lease = { owner, until: new Date(now.getTime() + leaseMs) };
    job.startedAt = now;
    job.attempt += 1;
    return { ...job };
  }

  async heartbeat(
    id: ObjectId,
    owner: string,
    leaseMs: number,
    progress?: number,
    now = new Date(),
  ): Promise<boolean> {
    const job = this.owned(id, owner);
    if (!job?.lease) return false;
    job.lease.until = new Date(now.getTime() + leaseMs);
    if (progress !== undefined) job.progress = progress;
    return true;
  }

  async markSucceeded(
    id: ObjectId,
    owner: string,
    result?: Record<string, unknown>,
    now = new Date(),
  ): Promise<boolean> {
    const job = this.owned(id, owner);
    if (!job) return false;
    Object.assign(job, {
      status: 'succeeded',
      progress: 1,
      result: result ?? null,
      lease: null,
      finishedAt: now,
    });
    return true;
  }

  async markFailed(
    id: ObjectId,
    owner: string,
    error: JobError,
    now = new Date(),
  ): Promise<boolean> {
    const job = this.owned(id, owner);
    if (!job) return false;
    Object.assign(job, { status: 'failed', error, lease: null, finishedAt: now });
    return true;
  }
}
