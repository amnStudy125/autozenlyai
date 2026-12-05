import { type ChildProcess, spawn } from 'node:child_process';
import { type JobHandler, StepError } from './worker';

/** Same folder-name rule as the web app (apps/web/lib/jobs.ts). */
const SLUG = /^web-[a-z0-9]+-[a-f0-9]{6}$/;
const STDERR_LIMIT = 2048;
// Short enough that a stopped run is gone within the few seconds Cloud Run allows after SIGTERM.
const KILL_GRACE_MS = 5_000;
const DEFAULT_MAX_VOICE_CHARS = 1500;
const DEFAULT_TIME_LIMIT_MS = 10 * 60 * 1000;
const DEFAULT_UPLOAD_LIMIT_MS = 5 * 60 * 1000;

/**
 * Applies the worker's own rules on top of what the queue says: a live run needs
 * AUTOZENLY_LIVE=1 on the worker too, and the voice cap is never above the worker's
 * AUTOZENLY_MAX_VOICE_CHARS. So a job written straight into the database can't spend more.
 */
export function applyWorkerLimits(p: MakeVideoPayload, env: NodeJS.ProcessEnv): MakeVideoPayload {
  if (p.live && env.AUTOZENLY_LIVE !== '1') {
    throw new Error(
      'This job asks for a live run, but AUTOZENLY_LIVE=1 is not set for the worker.',
    );
  }
  const own = Number(env.AUTOZENLY_MAX_VOICE_CHARS);
  const limit = Number.isFinite(own) && own > 0 ? Math.floor(own) : DEFAULT_MAX_VOICE_CHARS;
  return { ...p, maxVoiceChars: Math.min(p.maxVoiceChars, limit) };
}

/** How long one video may take (AUTOZENLY_JOB_TIMEOUT_MS, default 10 min), as in the web app. */
export function timeLimitMs(env: NodeJS.ProcessEnv): number {
  const n = Number(env.AUTOZENLY_JOB_TIMEOUT_MS);
  return Number.isFinite(n) && n > 0 ? n : DEFAULT_TIME_LIMIT_MS;
}

/** How long saving a finished video may take (AUTOZENLY_UPLOAD_TIMEOUT_MS, default 5 min). */
export function uploadLimitMs(env: NodeJS.ProcessEnv): number {
  const n = Number(env.AUTOZENLY_UPLOAD_TIMEOUT_MS);
  return Number.isFinite(n) && n > 0 ? n : DEFAULT_UPLOAD_LIMIT_MS;
}

/**
 * Runs the after-run step until it finishes or `signal` aborts (lost lease or time limit),
 * whichever comes first. The step gets the combined signal and stops at its next check.
 */
export function runUntilAborted<T>(
  step: (signal: AbortSignal) => Promise<T>,
  signal: AbortSignal,
  limitMs: number,
): Promise<T> {
  const both = AbortSignal.any([signal, AbortSignal.timeout(limitMs)]);
  return new Promise<T>((resolve, reject) => {
    const onAbort = () =>
      reject(
        new Error(
          signal.aborted
            ? 'the job was taken over by another worker'
            : `it took longer than ${Math.round(limitMs / 1000)} s`,
        ),
      );
    if (both.aborted) {
      onAbort();
      return;
    }
    both.addEventListener('abort', onAbort, { once: true });
    step(both).then(
      (v) => {
        both.removeEventListener('abort', onAbort);
        resolve(v);
      },
      (e) => {
        both.removeEventListener('abort', onAbort);
        reject(e);
      },
    );
  });
}

// The run has its own process group, so it would outlive the worker. If the worker exits
// for any reason (a crash, a second Ctrl-C), stop the run too.
const running = new Set<ChildProcess>();
let exitHook = false;
function watchExit() {
  if (exitHook) return;
  exitHook = true;
  process.on('exit', () => {
    for (const child of running) killGroup(child, 'SIGKILL');
  });
}

export type MakeVideoPayload = { slug: string; live: boolean; maxVoiceChars: number };

/** Reads and checks a "render" job's payload; throws on anything unexpected. */
export function parsePayload(payload: unknown): MakeVideoPayload {
  const p = (payload ?? {}) as Record<string, unknown>;
  if (typeof p.slug !== 'string' || !SLUG.test(p.slug))
    throw new Error('Job has no valid project slug.');
  const cap = Number(p.maxVoiceChars);
  return {
    slug: p.slug,
    live: p.live === true,
    maxVoiceChars: Number.isFinite(cap) && cap > 0 ? Math.floor(cap) : 1500,
  };
}

/**
 * Arguments and environment for `pnpm az make`, matching the web app's in-process runner:
 * offline runs use stand-ins; live runs get the hard voice cap and no pictures.
 */
export function makeCommand(
  p: MakeVideoPayload,
  baseEnv: NodeJS.ProcessEnv,
  projectsDir: string,
): { args: string[]; env: NodeJS.ProcessEnv } {
  const env: NodeJS.ProcessEnv = { ...baseEnv, AUTOZENLY_PROJECTS_DIR: projectsDir };
  if (p.live) {
    delete env.AUTOZENLY_OFFLINE;
    env.AUTOZENLY_VOICE_CHAR_CAP = String(p.maxVoiceChars);
    env.IMAGE_PROVIDER = 'none';
    return { args: ['-s', 'az', 'make', p.slug], env };
  }
  env.AUTOZENLY_OFFLINE = '1';
  return { args: ['-s', 'az', 'make', p.slug, '--offline'], env };
}

function killGroup(child: ChildProcess, signal: NodeJS.Signals) {
  try {
    if (child.pid === undefined) child.kill(signal);
    else process.kill(-child.pid, signal);
  } catch {
    child.kill(signal);
  }
}

type SpawnFn = typeof spawn;

/**
 * The "render" job: makes the whole video for one project folder with `pnpm az make`.
 * If the lease is lost, the run's process group is stopped so two workers never spend twice.
 */
export function makeVideoHandler(opts: {
  root: string;
  projectsDir: string;
  env?: NodeJS.ProcessEnv;
  spawnFn?: SpawnFn;
  /** Runs after a successful `az make` (e.g. upload the video); its result joins the job's. */
  afterRun?: (slug: string, signal: AbortSignal) => Promise<Record<string, unknown>>;
}): JobHandler {
  const spawnFn = opts.spawnFn ?? spawn;
  return ({ job, signal }) =>
    new Promise((resolve, reject) => {
      const baseEnv = opts.env ?? process.env;
      let payload: MakeVideoPayload;
      try {
        payload = applyWorkerLimits(parsePayload(job.payload), baseEnv);
      } catch (err) {
        reject(err);
        return;
      }
      const { args, env } = makeCommand(payload, baseEnv, opts.projectsDir);
      const child = spawnFn('pnpm', args, {
        cwd: opts.root,
        env,
        stdio: ['ignore', 'ignore', 'pipe'],
        detached: true,
      });
      watchExit();
      running.add(child);
      let stderr = '';
      let timedOut = false;
      const limit = timeLimitMs(baseEnv);
      const timer = setTimeout(() => {
        timedOut = true;
        stop();
      }, limit);
      timer.unref();
      child.stderr?.on('data', (c: Buffer) => {
        stderr = (stderr + c.toString('utf8')).slice(-STDERR_LIMIT);
      });
      function stop() {
        killGroup(child, 'SIGTERM');
        setTimeout(() => killGroup(child, 'SIGKILL'), KILL_GRACE_MS).unref();
      }
      const onAbort = () => stop();
      signal.addEventListener('abort', onAbort, { once: true });
      const cleanup = () => {
        clearTimeout(timer);
        running.delete(child);
        signal.removeEventListener('abort', onAbort);
      };
      child.on('error', (err) => {
        cleanup();
        reject(err);
      });
      child.on('exit', (code, sig) => {
        cleanup();
        if (timedOut)
          reject(
            new Error(`The run took longer than ${Math.round(limit / 1000)} s and was stopped.`),
          );
        else if (code === 0) {
          const afterRun = opts.afterRun;
          if (!afterRun) resolve({ slug: payload.slug });
          else
            runUntilAborted((s) => afterRun(payload.slug, s), signal, uploadLimitMs(baseEnv)).then(
              (extra) => resolve({ slug: payload.slug, ...extra }),
              (err) =>
                reject(
                  new StepError(
                    `The video was made but saving it failed: ${err instanceof Error ? err.message : String(err)}. Retry the upload with: pnpm worker upload ${payload.slug}`,
                    'UPLOAD_FAILED',
                  ),
                ),
            );
        } else {
          const last = stderr.trim().split('\n').at(-1);
          reject(new Error(`az make exited (${sig ?? `code ${code}`})${last ? `: ${last}` : ''}`));
        }
      });
    });
}
