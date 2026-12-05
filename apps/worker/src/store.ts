import type { JobDoc, JobType } from '@autozenly/repo-mongo';
import type { ObjectId } from 'mongodb';

export type JobError = { code: string; message: string; retryable: boolean };

/**
 * The job-store methods the worker needs. `MongoJobsRepo` implements this,
 * and `MemoryJobStore` is an in-memory stand-in for tests and local runs.
 */
export interface JobStore {
  claimNext(owner: string, leaseMs: number, now?: Date, types?: JobType[]): Promise<JobDoc | null>;
  heartbeat(
    jobId: ObjectId,
    owner: string,
    leaseMs: number,
    progress?: number,
    now?: Date,
  ): Promise<boolean>;
  markSucceeded(
    jobId: ObjectId,
    owner: string,
    result?: Record<string, unknown>,
    now?: Date,
  ): Promise<boolean>;
  markFailed(jobId: ObjectId, owner: string, error: JobError, now?: Date): Promise<boolean>;
}
