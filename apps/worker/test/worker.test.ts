import { describe, expect, it } from 'vitest';
import { MemoryJobStore } from '../src/memory-store';
import { runOnce, StepError, startWorker } from '../src/worker';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe('runOnce', () => {
  it('returns idle when nothing is queued', async () => {
    const store = new MemoryJobStore();
    expect(await runOnce({ store, handlers: { plan: async () => undefined }, owner: 'w1' })).toBe(
      'idle',
    );
  });

  it('runs a job to succeeded and saves the result', async () => {
    const store = new MemoryJobStore();
    const job = store.add('plan');
    const outcome = await runOnce({
      store,
      owner: 'w1',
      handlers: { plan: async () => ({ scenes: 5 }) },
    });
    expect(outcome).toBe('succeeded');
    const saved = store.get(job._id);
    expect(saved?.status).toBe('succeeded');
    expect(saved?.result).toEqual({ scenes: 5 });
    expect(saved?.attempt).toBe(1);
    expect(saved?.lease).toBeNull();
  });

  it('takes the oldest job first', async () => {
    const store = new MemoryJobStore();
    const older = store.add('plan', new Date(1000));
    store.add('plan', new Date(2000));
    const seen: string[] = [];
    await runOnce({
      store,
      owner: 'w1',
      handlers: {
        plan: async ({ job }) => {
          seen.push(job._id.toHexString());
          return undefined;
        },
      },
    });
    expect(seen).toEqual([older._id.toHexString()]);
  });

  it('marks the job failed with the error when the handler throws', async () => {
    const store = new MemoryJobStore();
    const job = store.add('voice');
    const outcome = await runOnce({
      store,
      owner: 'w1',
      handlers: {
        voice: async () => {
          throw new Error('tts down');
        },
      },
    });
    expect(outcome).toBe('failed');
    expect(store.get(job._id)?.error).toEqual({
      code: 'STEP_FAILED',
      message: 'tts down',
      retryable: true,
    });
  });

  it("keeps a StepError's own failure code", async () => {
    const store = new MemoryJobStore();
    const job = store.add('render');
    await runOnce({
      store,
      owner: 'w1',
      handlers: {
        render: async () => {
          throw new StepError('saving failed', 'UPLOAD_FAILED');
        },
      },
    });
    expect(store.get(job._id)?.error).toEqual({
      code: 'UPLOAD_FAILED',
      message: 'saving failed',
      retryable: true,
    });
  });

  it('refuses to run with no handlers, and leaves the queue alone', async () => {
    const store = new MemoryJobStore();
    const job = store.add('render');
    await expect(runOnce({ store, handlers: {}, owner: 'w1' })).rejects.toThrow(/no step handlers/);
    expect(() => startWorker({ store, handlers: {}, owner: 'w1' })).toThrow(/Not starting/);
    expect(store.get(job._id)?.status).toBe('queued');
  });

  it('only claims job types it has a handler for', async () => {
    const store = new MemoryJobStore();
    const render = store.add('render', new Date(1000));
    const plan = store.add('plan', new Date(2000));
    const outcome = await runOnce({
      store,
      owner: 'w1',
      handlers: { plan: async () => undefined },
    });
    expect(outcome).toBe('succeeded');
    expect(store.get(plan._id)?.status).toBe('succeeded');
    expect(store.get(render._id)?.status).toBe('queued');
  });

  it('never claims a job that has used all its attempts', async () => {
    const store = new MemoryJobStore();
    const job = store.add('plan');
    job.status = 'running';
    job.attempt = 3;
    job.lease = { owner: 'dead-worker', until: new Date(0) };
    expect(await runOnce({ store, owner: 'w1', handlers: { plan: async () => undefined } })).toBe(
      'idle',
    );
    expect(store.get(job._id)?.attempt).toBe(3);
  });

  it('stops the job when heartbeats keep failing, before the lease runs out', async () => {
    const store = new MemoryJobStore();
    const job = store.add('voice');
    store.heartbeat = async () => {
      throw new Error('db unreachable');
    };
    let aborted = false;
    const outcome = await runOnce({
      store,
      owner: 'w1',
      leaseMs: 60,
      heartbeatMs: 15,
      handlers: {
        voice: async ({ signal }) => {
          await sleep(150);
          aborted = signal.aborted;
          return { paid: true };
        },
      },
    });
    expect(outcome).toBe('lost');
    expect(aborted).toBe(true);
    expect(store.get(job._id)?.result).toBeNull();
  });

  it('keeps extending the lease and saves progress while a long job runs', async () => {
    const store = new MemoryJobStore();
    const job = store.add('render');
    const leases: number[] = [];
    await runOnce({
      store,
      owner: 'w1',
      leaseMs: 60,
      heartbeatMs: 15,
      handlers: {
        render: async ({ progress }) => {
          progress(0.5);
          for (let i = 0; i < 4; i++) {
            await sleep(25);
            const until = store.get(job._id)?.lease?.until.getTime();
            if (until) leases.push(until);
          }
          return undefined;
        },
      },
    });
    // The job ran ~100 ms on a 60 ms lease, so it only finished because the lease kept moving.
    expect(store.get(job._id)?.status).toBe('succeeded');
    expect(new Set(leases).size).toBeGreaterThan(1);
    expect(leases.at(-1) ?? 0).toBeGreaterThan(leases[0] ?? 0);
  });

  it('aborts and does not write a result when another worker takes the lease', async () => {
    const store = new MemoryJobStore();
    const job = store.add('render');
    let aborted = false;
    const outcome = await runOnce({
      store,
      owner: 'w1',
      leaseMs: 60,
      heartbeatMs: 10,
      handlers: {
        render: async ({ signal }) => {
          // Simulate another worker taking over the job.
          const live = store.get(job._id);
          if (live?.lease) live.lease.owner = 'w2';
          await sleep(40);
          aborted = signal.aborted;
          return { from: 'w1' };
        },
      },
    });
    expect(outcome).toBe('lost');
    expect(aborted).toBe(true);
    expect(store.get(job._id)?.status).toBe('running');
    expect(store.get(job._id)?.result).toBeNull();
  });
});

describe('startWorker', () => {
  it('works through the queue and stops cleanly', async () => {
    const store = new MemoryJobStore();
    store.add('plan');
    store.add('voice');
    const worker = startWorker({
      store,
      owner: 'w1',
      idleMs: 5,
      handlers: { plan: async () => undefined, voice: async () => undefined },
    });
    await sleep(50);
    await worker.stop();
    expect(store.jobs.map((j) => j.status)).toEqual(['succeeded', 'succeeded']);
  });

  it('waits for the running job before stopping', async () => {
    const store = new MemoryJobStore();
    const job = store.add('render');
    let started = false;
    const worker = startWorker({
      store,
      owner: 'w1',
      idleMs: 5,
      handlers: {
        render: async () => {
          started = true;
          await sleep(40);
          return undefined;
        },
      },
    });
    while (!started) await sleep(2);
    await worker.stop();
    expect(store.get(job._id)?.status).toBe('succeeded');
  });

  it('with now, stops the running job and marks it WORKER_STOPPED', async () => {
    const store = new MemoryJobStore();
    const job = store.add('render');
    store.add('render');
    let started = false;
    const worker = startWorker({
      store,
      owner: 'w1',
      idleMs: 5,
      handlers: {
        render: ({ signal }) =>
          new Promise((_resolve, reject) => {
            started = true;
            signal.addEventListener('abort', () => reject(signal.reason), { once: true });
          }),
      },
    });
    while (!started) await sleep(2);
    await worker.stop({ now: true });
    expect(store.get(job._id)?.status).toBe('failed');
    expect(store.get(job._id)?.error).toMatchObject({ code: 'WORKER_STOPPED', retryable: true });
    // The next job was never started.
    expect(store.jobs[1]?.status).toBe('queued');
  });
});
