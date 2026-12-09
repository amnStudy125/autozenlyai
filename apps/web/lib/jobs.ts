import { type ChildProcess, spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import type { Settings, StepName } from '@autozenly/core';
import { FILES, ProjectInput, ProjectState, Storyboard } from '@autozenly/pipeline';

/**
 * In-process job runner (queue-inproc). Each job is an offline `az make` run in a child
 * process, so the Remotion renderer and Chromium stay out of the Next.js server bundle.
 * One job runs at a time; progress is read back from the project's state.json.
 */

// `next dev` and `next start` run from apps/web.
const ROOT = resolve(
  process.env.AUTOZENLY_ROOT ?? join(/* turbopackIgnore: true */ process.cwd(), '..', '..'),
);
export function projectsDir(env: Record<string, string | undefined> = process.env): string {
  if (env.AUTOZENLY_PROJECTS_DIR) return resolve(env.AUTOZENLY_PROJECTS_DIR);
  // On Vercel only the temp folder is writable. Folders there are short-lived; with the cloud
  // worker the job carries the project's files and status, so nothing depends on them.
  if (env.VERCEL) return join(tmpdir(), 'autozenly-projects');
  return resolve(join(/* turbopackIgnore: true */ ROOT, 'projects'));
}

const SLUG = /^web-[a-z0-9]+-[a-f0-9]{6}$/;
const MAX_FINISHED = 100;
const STDERR_LIMIT = 2048;

type Running = { slug: string; child: ChildProcess; timer?: NodeJS.Timeout };
type Finished = {
  exitCode: number | null;
  signal: NodeJS.Signals | null;
  stderr: string;
  /** Set when the run hit the time limit and was stopped. */
  timedOutMs?: number;
};

/**
 * Signals the run's whole process group. `pnpm az make` starts node, which starts the
 * renderer and Chromium, so killing only the pnpm process would leave them running.
 */
export function stopRun(child: ChildProcess, signal: NodeJS.Signals): void {
  try {
    if (child.pid !== undefined) process.kill(-child.pid, signal);
    else child.kill(signal);
  } catch {
    try {
      child.kill(signal);
    } catch {
      // Already gone.
    }
  }
}

const DEFAULT_TIME_LIMIT_MS = 10 * 60 * 1000;
const KILL_GRACE_MS = 10 * 1000;

/** SIGTERM now, then SIGKILL after a grace period, since the group may outlive pnpm. */
export function stopRunHard(child: ChildProcess, graceMs = KILL_GRACE_MS): void {
  stopRun(child, 'SIGTERM');
  const force = setTimeout(() => stopRun(child, 'SIGKILL'), graceMs);
  force.unref();
}

/** How long one run may take before it is stopped (AUTOZENLY_JOB_TIMEOUT_MS, default 10 min). */
export function jobTimeLimitMs(): number {
  const n = Number(process.env.AUTOZENLY_JOB_TIMEOUT_MS);
  return Number.isFinite(n) && n > 0 ? n : DEFAULT_TIME_LIMIT_MS;
}

/**
 * Stops a run that goes past the time limit: SIGTERM, then SIGKILL after a grace period.
 * The job slot is freed straight away, so a hung run never blocks the next Generate.
 */
export function armTimeLimit(slug: string, child: ChildProcess, limitMs: number): NodeJS.Timeout {
  const timer = setTimeout(() => {
    if (jobs.running?.slug !== slug) return;
    jobs.running = null;
    recordFinished(slug, { exitCode: null, signal: 'SIGTERM', stderr: '', timedOutMs: limitMs });
    console.error(`[jobs] ${slug} passed the ${limitMs} ms time limit; stopping it`);
    stopRunHard(child);
  }, limitMs);
  timer.unref();
  return timer;
}

// Kept on globalThis so a dev-server hot reload doesn't lose track of a running job.
const g = globalThis as unknown as {
  __azJobs?: { running: Running | null; finished: Map<string, Finished> };
};
g.__azJobs ??= { running: null, finished: new Map() };

// The run has its own process group, so it would outlive the server. When the server exits
// (Ctrl-C, SIGTERM from the host, or a crash that reaches process exit), kill the run too.
const gHook = globalThis as unknown as { __azJobsExitHook?: boolean };
if (!gHook.__azJobsExitHook) {
  gHook.__azJobsExitHook = true;
  process.on('exit', () => {
    const child = g.__azJobs?.running?.child;
    if (child) stopRun(child, 'SIGKILL');
  });
}
const jobs = g.__azJobs;

function recordFinished(slug: string, entry: Finished) {
  jobs.finished.delete(slug);
  jobs.finished.set(slug, entry);
  while (jobs.finished.size > MAX_FINISHED) {
    const oldest = jobs.finished.keys().next().value;
    if (oldest === undefined) break;
    jobs.finished.delete(oldest);
  }
}

export class JobBusyError extends Error {}

export function isSlug(s: string): boolean {
  return SLUG.test(s);
}

export type VersionEntry = {
  version: number;
  label: string;
  at: string;
  storyboard: Storyboard;
};

export type StartInput =
  | {
      mode: 'topic';
      topic: string;
      settings: Settings;
      storyboard: Storyboard;
      versions?: VersionEntry[];
    }
  | {
      mode: 'notes';
      notes: string;
      settings: Settings;
      storyboard: Storyboard;
      versions?: VersionEntry[];
    };

const MAX_VERSIONS = 20;

/** Persists storyboard versions to versions/v<N>.json and trims older files beyond the last 20. */
function persistVersions(dir: string, versions: VersionEntry[], current: Storyboard) {
  const vDir = join(dir, 'versions');
  mkdirSync(vDir, { recursive: true });
  const list =
    versions.length > 0
      ? versions.slice(-MAX_VERSIONS)
      : [
          {
            version: 1,
            label: 'Generated storyboard',
            at: new Date().toISOString(),
            storyboard: current,
          },
        ];
  for (const entry of list) {
    const vNum = Math.max(1, Math.floor(entry.version));
    writeFileSync(
      join(vDir, `v${vNum}.json`),
      `${JSON.stringify({ version: vNum, label: entry.label, at: entry.at, storyboard: Storyboard.parse(entry.storyboard) }, null, 2)}\n`,
    );
  }
  const files = readdirSync(vDir)
    .map((name) => ({ name, num: Number(name.match(/^v(\d+)\.json$/)?.[1] ?? 0) }))
    .filter((f) => f.num > 0)
    .sort((a, b) => a.num - b.num);
  for (const stale of files.slice(0, Math.max(0, files.length - MAX_VERSIONS))) {
    unlinkSync(join(vDir, stale.name));
  }
}

/** The two files `az make` needs, as written into the project folder. */
export type ProjectFiles = { input: unknown; storyboard: unknown };

/**
 * Validates the request and writes input.json, the edited storyboard.json and its versions
 * into a new project folder. Returns the folder name (slug) and the two files' contents, so a
 * queued job can carry them to a worker on another machine.
 */
export function writeProject(req: StartInput): {
  slug: string;
  pDir: string;
  files: ProjectFiles;
} {
  // Validate all inputs before creating any directory on disk.
  const createdAt = new Date().toISOString();
  const input = ProjectInput.parse(
    req.mode === 'topic'
      ? { mode: 'topic', topic: req.topic, settings: req.settings, createdAt }
      : {
          mode: 'notes',
          notes: req.notes,
          title: req.storyboard.title,
          settings: req.settings,
          createdAt,
        },
  );
  const parsedStoryboard = alignStyle(Storyboard.parse(req.storyboard), input.settings);
  const parsedVersions = (req.versions ?? []).slice(-MAX_VERSIONS).map((entry) => ({
    ...entry,
    storyboard: Storyboard.parse(entry.storyboard),
  }));

  const pDir = projectsDir();
  const slug = `web-${Date.now().toString(36)}-${randomBytes(3).toString('hex')}`;
  const dir = join(pDir, slug);
  mkdirSync(dir, { recursive: true });

  const json = (v: unknown) => `${JSON.stringify(v, null, 2)}\n`;
  writeFileSync(join(dir, FILES.input), json(input));
  // make() keeps an existing storyboard.json, so the user's edits are what gets voiced.
  writeFileSync(join(dir, FILES.storyboard), json(parsedStoryboard));
  persistVersions(dir, parsedVersions, parsedStoryboard);

  return { slug, pDir, files: { input, storyboard: parsedStoryboard } };
}

/**
 * The run's style is the one in the request settings (the user's latest pick), so the rendered
 * style and the picture step always agree: a Flat Cartoon request makes no pictures even when
 * the storyboard sent with it named another style. Under "Let AI choose" the storyboard keeps
 * the planner's pick. The mascot choice follows the request too.
 */
export function alignStyle(storyboard: Storyboard, settings: Settings): Storyboard {
  // The mascot choice also follows the request (unset = on for Flat Cartoon only).
  const { mascot: _m, ...base } = storyboard.settings;
  const mascot = settings.mascot === undefined ? {} : { mascot: settings.mascot };
  if (settings.styleAuto) return { ...storyboard, settings: { ...base, ...mascot } };
  const { styleAuto: _auto, ...rest } = base;
  return { ...storyboard, settings: { ...rest, ...mascot, templateId: settings.templateId } };
}

/**
 * Writes input.json and the edited storyboard.json, then starts the run. With `live`,
 * the run uses the real APIs (keys from .env); otherwise the offline stand-ins.
 */
export function startJob(
  req: StartInput,
  opts: { live?: boolean; maxVoiceChars?: number } = {},
): string {
  if (jobs.running) throw new JobBusyError('A video is already being made. Wait for it to finish.');
  const { slug, pDir } = writeProject(req);

  const live = opts.live === true;
  const args = live ? ['-s', 'az', 'make', slug] : ['-s', 'az', 'make', slug, '--offline'];
  const childEnv: NodeJS.ProcessEnv = { ...process.env, AUTOZENLY_PROJECTS_DIR: pDir };
  if (live) {
    delete childEnv.AUTOZENLY_OFFLINE;
    // Hard stop inside the run: every character sent to ElevenLabs, retries included, counts.
    childEnv.AUTOZENLY_VOICE_CHAR_CAP = String(opts.maxVoiceChars ?? 1500);
    // Pictures have no cap yet, so live web runs don't call Higgsfield.
    childEnv.IMAGE_PROVIDER = 'none';
  } else childEnv.AUTOZENLY_OFFLINE = '1';
  const child = spawn('pnpm', args, {
    cwd: ROOT,
    env: childEnv,
    stdio: ['ignore', 'ignore', 'pipe'],
    // Own process group, so the time limit can stop the renderer and Chromium too.
    detached: true,
  });
  let stderrTail = '';
  child.stderr?.on('data', (chunk: Buffer) => {
    stderrTail = (stderrTail + chunk.toString('utf8')).slice(-STDERR_LIMIT);
  });

  const timer = armTimeLimit(slug, child, jobTimeLimitMs());
  jobs.running = { slug, child, timer };
  const done = (exitCode: number | null, signal: NodeJS.Signals | null, errMsg?: string) => {
    clearTimeout(timer);
    if (jobs.running?.slug === slug) jobs.running = null;
    // A run stopped by the time limit keeps that reason rather than the kill signal.
    if (jobs.finished.get(slug)?.timedOutMs) return;
    const stderr = errMsg ? (stderrTail ? `${stderrTail}\n${errMsg}` : errMsg) : stderrTail;
    if (exitCode !== 0 && stderr.trim()) {
      console.error(`[jobs] ${slug} exited (code=${exitCode}, signal=${signal}):\n${stderr}`);
    }
    recordFinished(slug, { exitCode, signal, stderr });
  };
  child.on('exit', (code, signal) => done(code, signal));
  child.on('error', (err) => done(-1, null, err.message));
  return slug;
}

const STAGES: { label: string; steps: StepName[] }[] = [
  { label: 'Voiceover', steps: ['plan', 'voice'] },
  { label: 'Captions & timing', steps: ['timing'] },
  { label: 'Motion graphics', steps: ['images', 'compose'] },
  { label: 'Rendering', steps: ['render'] },
];

export type JobStatus = {
  slug: string;
  status: 'running' | 'done' | 'failed';
  /** Index into `stages` of the stage in progress (stages.length when done). */
  stage: number;
  stages: string[];
  error?: string;
  video?: string;
  /** The video is fine, but something after it went wrong (e.g. the cloud copy failed). */
  warning?: string;
};

function readProjectState(statePath: string) {
  if (!existsSync(statePath)) return null;
  try {
    return ProjectState.safeParse(JSON.parse(readFileSync(statePath, 'utf8')));
  } catch {
    return null;
  }
}

/** A run's state as the worker's job queue sees it (worker runner only). */
export type QueuedRun = {
  state: 'queued' | 'running' | 'succeeded' | 'failed';
  error?: string;
  /** The job's failure code, e.g. UPLOAD_FAILED. */
  code?: string;
  /** gs:// address of the finished video, when the worker saved it to Cloud Storage. */
  video?: string;
};

/** Failure code the worker uses when the video was made but its cloud copy failed. */
export const UPLOAD_FAILED = 'UPLOAD_FAILED';

/**
 * Progress of a run, read from its project folder. Runs started in this process are tracked
 * here; runs made by the worker pass `queued`, the job's state from MongoDB.
 */
/**
 * Status of a video made by a worker on another machine (Cloud Run), when this server has no
 * project folder to read: it comes from the job alone. The video plays from Cloud Storage.
 */
export function cloudJobStatus(slug: string, queued: QueuedRun): JobStatus {
  const stages = STAGES.map((s) => s.label);
  if (queued.state === 'queued' || queued.state === 'running') {
    return { slug, status: 'running', stage: 0, stages };
  }
  if (queued.state === 'succeeded') {
    if (queued.video) {
      // Same shape as a local render (output/<file>); the bucket address stays on the server.
      const file = queued.video.split('/').at(-1) ?? '';
      return { slug, status: 'done', stage: stages.length, stages, video: `output/${file}` };
    }
    return {
      slug,
      status: 'failed',
      stage: 0,
      stages,
      error: 'The video was made, but its cloud copy is missing.',
    };
  }
  const error =
    queued.code === UPLOAD_FAILED
      ? 'The video was made, but saving it to the cloud failed. Please try again.'
      : (queued.error ?? 'The run failed.');
  return { slug, status: 'failed', stage: 0, stages, error };
}

export function jobStatus(slug: string, queued?: QueuedRun | null): JobStatus | null {
  const dir = join(projectsDir(), slug);
  if (!existsSync(join(dir, FILES.input))) return null;
  const stages = STAGES.map((s) => s.label);
  const state = readProjectState(join(dir, FILES.state));
  const steps = state?.success ? state.data.steps : {};
  const viaWorker = queued !== undefined;
  const running = viaWorker
    ? queued?.state === 'queued' || queued?.state === 'running'
    : jobs.running?.slug === slug;

  const failedStep = Object.values(steps).find((s) => s?.status === 'failed');
  const stage = STAGES.findIndex((st) => st.steps.some((n) => steps[n]?.status !== 'done'));
  const lastRender = state?.success ? state.data.renders.at(-1) : undefined;

  const timedOut = viaWorker ? undefined : jobs.finished.get(slug)?.timedOutMs;
  if (timedOut && !running) {
    const minutes = Math.round(timedOut / 60000);
    return {
      slug,
      status: 'failed',
      stage: Math.max(stage, 0),
      stages,
      error: `The run took longer than ${minutes >= 1 ? `${minutes} min` : `${Math.round(timedOut / 1000)} s`} and was stopped. Try again.`,
    };
  }
  if (failedStep) {
    if (running && !viaWorker) {
      if (jobs.running) stopRunHard(jobs.running.child);
      jobs.running = null;
    }
    return {
      slug,
      status: 'failed',
      stage: Math.max(stage, 0),
      stages,
      error: failedStep.error?.message ?? 'The run failed.',
    };
  }
  if (stage === -1 && lastRender && !running) {
    const uploadFailed = viaWorker && queued?.state === 'failed' && queued.code === UPLOAD_FAILED;
    return {
      slug,
      status: 'done',
      stage: stages.length,
      stages,
      video: lastRender.video,
      ...(uploadFailed
        ? {
            warning: `The video is ready on this computer, but saving the cloud copy failed. Retry with: pnpm worker upload ${slug}`,
          }
        : {}),
    };
  }
  if (viaWorker && !running) {
    const error =
      queued?.state === 'failed'
        ? (queued.error ?? 'The run failed.')
        : queued
          ? 'The run finished without a video.'
          : 'This run is not in the queue.';
    return { slug, status: 'failed', stage: Math.max(stage, 0), stages, error };
  }
  const exited = jobs.finished.get(slug);
  if (!running && exited) {
    const detail = exited.stderr.trim().split('\n').at(-1);
    const reason =
      exited.signal !== null
        ? `The run was stopped by signal ${exited.signal}.`
        : exited.exitCode !== null
          ? `The run stopped (exit code ${exited.exitCode}).`
          : 'The run stopped unexpectedly.';
    return {
      slug,
      status: 'failed',
      stage: Math.max(stage, 0),
      stages,
      error: detail ? `${reason} ${detail}` : reason,
    };
  }
  if (!running) {
    // Not ours (e.g. the server restarted mid-run): report it as stopped rather than spin forever.
    return { slug, status: 'failed', stage: Math.max(stage, 0), stages, error: 'The run stopped.' };
  }
  return { slug, status: 'running', stage: Math.max(stage, 0), stages };
}

/** Absolute path of the finished video, or null. */
export function videoPath(slug: string): string | null {
  // Read the folder only, so this works whoever made the video (this server or the worker).
  const s = jobStatus(slug, { state: 'succeeded' });
  if (s?.status !== 'done' || !s.video) return null;
  const projectDir = resolve(projectsDir(), slug);
  const path = resolve(projectDir, s.video);
  return path.startsWith(`${projectDir}${sep}`) && existsSync(path) ? path : null;
}
