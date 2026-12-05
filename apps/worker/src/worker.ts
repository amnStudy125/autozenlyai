import type { JobDoc, JobType } from '@autozenly/repo-mongo';
import type { JobStore } from './store';

/** What a step handler gets: the job, a way to report progress, and a signal for a lost lease. */
export type JobContext = {
  job: JobDoc;
  signal: AbortSignal;
  progress: (fraction: number) => void;
};

export type JobHandler = (ctx: JobContext) => Promise<Record<string, unknown> | undefined>;

export type WorkerOptions = {
  store: JobStore;
  handlers: Partial<Record<JobType, JobHandler>>;
  /** Unique name for this worker; it owns the leases it takes. */
  owner: string;
  /** How long a lease lasts before another worker may take the job. */
  leaseMs?: number;
  /** How often to extend the lease while a job runs (defaults to a third of leaseMs). */
  heartbeatMs?: number;
  /** How long to wait when no job is ready. */
  idleMs?: number;
  log?: (msg: string) => void;
  /** Aborted when the worker must stop now (e.g. SIGTERM): the running job is stopped and failed. */
  shutdown?: AbortSignal;
  /**
   * Stop by itself once no job is waiting (a Cloud Run job started for one video). Repeated
   * database errors also end the run, so a broken worker doesn't keep running and costing.
   */
  exitWhenIdle?: boolean;
};

/** With exitWhenIdle, how many worker errors in a row end the run. */
export const MAX_ERRORS_WHEN_EXITING = 5;

/** Failure code for a job stopped because the worker itself was shutting down. */
export const WORKER_STOPPED = 'WORKER_STOPPED';

export type JobOutcome = 'idle' | 'succeeded' | 'failed' | 'lost';

/** A handler error with its own failure code, e.g. UPLOAD_FAILED; others are STEP_FAILED. */
export class StepError extends Error {
  constructor(
    message: string,
    readonly code: string,
    readonly retryable = true,
  ) {
    super(message);
    this.name = 'StepError';
  }
}

const DEFAULT_LEASE_MS = 60_000;
const DEFAULT_IDLE_MS = 1_000;

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

/** The job types this worker has a handler for. */
export function handledTypes(handlers: WorkerOptions['handlers']): JobType[] {
  return (Object.keys(handlers) as JobType[]).filter((t) => typeof handlers[t] === 'function');
}

/**
 * Claims one job and runs it. The lease is extended on a timer while the handler runs;
 * if the lease is lost (another worker took over), the handler is aborted and the
 * result is not written.
 */
export async function runOnce(opts: WorkerOptions): Promise<JobOutcome> {
  const leaseMs = opts.leaseMs ?? DEFAULT_LEASE_MS;
  const heartbeatMs = opts.heartbeatMs ?? Math.max(10, Math.floor(leaseMs / 3));
  const log = opts.log ?? (() => {});

  const types = handledTypes(opts.handlers);
  if (types.length === 0) throw new Error('Worker has no step handlers.');
  const job = await opts.store.claimNext(opts.owner, leaseMs, new Date(), types);
  if (!job) return 'idle';

  const abort = new AbortController();
  let progress: number | undefined;
  let lost = false;
  let beating = false;
  // The lease is only safe until the last successful heartbeat plus leaseMs.
  let leaseSafeUntil = Date.now() + leaseMs;
  const loseLease = (why: string) => {
    if (lost) return;
    lost = true;
    log(`job ${job._id} (${job.type}) stopped: ${why}`);
    abort.abort(new Error(why));
  };

  let stoppedForShutdown = false;
  const onShutdown = () => {
    if (lost || stoppedForShutdown) return;
    stoppedForShutdown = true;
    log(`job ${job._id} (${job.type}) stopping: the worker is shutting down`);
    abort.abort(new Error('the worker is shutting down'));
  };
  if (opts.shutdown?.aborted) onShutdown();
  else opts.shutdown?.addEventListener('abort', onShutdown, { once: true });

  const timer = setInterval(() => {
    if (lost) return;
    // Stop before another worker can take the job, so paid steps never run twice.
    if (Date.now() + heartbeatMs >= leaseSafeUntil) {
      loseLease('lease could not be renewed in time');
      return;
    }
    if (beating) return;
    beating = true;
    const sentAt = Date.now();
    opts.store
      .heartbeat(job._id, opts.owner, leaseMs, progress)
      .then((ok) => {
        if (ok) leaseSafeUntil = sentAt + leaseMs;
        else loseLease('lease taken by another worker');
      })
      .catch((err) => log(`heartbeat error for ${job._id}: ${errorMessage(err)}`))
      .finally(() => {
        beating = false;
      });
  }, heartbeatMs);

  try {
    const handler = opts.handlers[job.type];
    if (!handler) {
      await opts.store.markFailed(job._id, opts.owner, {
        code: 'NO_HANDLER',
        message: `No handler for job type "${job.type}".`,
        retryable: false,
      });
      log(`job ${job._id} (${job.type}) failed: no handler`);
      return 'failed';
    }

    try {
      const result = await handler({
        job,
        signal: abort.signal,
        progress: (f) => {
          progress = Math.min(1, Math.max(0, f));
        },
      });
      if (lost) return 'lost';
      const ok = await opts.store.markSucceeded(job._id, opts.owner, result);
      log(`job ${job._id} (${job.type}) ${ok ? 'succeeded' : 'finished but lease was lost'}`);
      return ok ? 'succeeded' : 'lost';
    } catch (err) {
      if (lost) return 'lost';
      const ok = await opts.store.markFailed(
        job._id,
        opts.owner,
        stoppedForShutdown
          ? {
              code: WORKER_STOPPED,
              message: 'The worker was stopped while making this video. Try again.',
              retryable: true,
            }
          : {
              code: err instanceof StepError ? err.code : 'STEP_FAILED',
              message: errorMessage(err),
              retryable: err instanceof StepError ? err.retryable : true,
            },
      );
      log(`job ${job._id} (${job.type}) failed: ${errorMessage(err)}`);
      return ok ? 'failed' : 'lost';
    }
  } finally {
    clearInterval(timer);
    opts.shutdown?.removeEventListener('abort', onShutdown);
  }
}

/** Runs jobs one at a time until `stop()` is called. `stop()` waits for the current job. */
export function startWorker(opts: WorkerOptions): {
  stop: (o?: { now?: boolean }) => Promise<void>;
  /** Settles when the worker has stopped; with exitWhenIdle, `failed` says if errors ended it. */
  done: Promise<{ failed: boolean }>;
} {
  if (handledTypes(opts.handlers).length === 0) {
    throw new Error('Worker has no step handlers, so it would only fail jobs. Not starting.');
  }
  const idleMs = opts.idleMs ?? DEFAULT_IDLE_MS;
  const log = opts.log ?? (() => {});
  let stopping = false;
  let wake: (() => void) | undefined;

  const shutdown = new AbortController();
  const loop = (async () => {
    let errorsInARow = 0;
    while (!stopping) {
      let outcome: JobOutcome;
      let errored = false;
      try {
        outcome = await runOnce({ ...opts, shutdown: shutdown.signal });
        errorsInARow = 0;
      } catch (err) {
        log(`worker error: ${errorMessage(err)}`);
        outcome = 'idle';
        errored = true;
        errorsInARow += 1;
      }
      if (opts.exitWhenIdle && outcome === 'idle') {
        if (!errored) {
          log('no more jobs; stopping');
          return { failed: false };
        }
        if (errorsInARow >= MAX_ERRORS_WHEN_EXITING) {
          log(`${errorsInARow} worker errors in a row; stopping`);
          return { failed: true };
        }
      }
      if (outcome === 'idle' && !stopping) {
        await new Promise<void>((resolve) => {
          const t = setTimeout(resolve, idleMs);
          wake = () => {
            clearTimeout(t);
            resolve();
          };
        });
        wake = undefined;
      }
    }
    return { failed: false };
  })();

  return {
    /** Stops taking jobs. Waits for the current job, or with `now` stops and fails it first. */
    stop: async (o?: { now?: boolean }) => {
      stopping = true;
      if (o?.now) shutdown.abort();
      wake?.();
      await loop;
    },
    done: loop,
  };
}
