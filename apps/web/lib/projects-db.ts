import type { Storyboard } from '@autozenly/pipeline';
import {
  connectMongo,
  type Db,
  ensureSchema,
  MongoJobsRepo,
  MongoProjectsRepo,
  ObjectId,
  type ProjectDoc,
} from '@autozenly/repo-mongo';
import type { ProjectFiles, QueuedRun, StartInput } from './jobs';

/**
 * Projects saved in MongoDB (local Docker for now). Used only when MONGODB_URI is set;
 * without it the app works from the project folders alone. Database errors are logged and
 * never stop a video run.
 */

type Repos = { db: Db; projects: MongoProjectsRepo; jobs: MongoJobsRepo };
const g = globalThis as unknown as { __azRepos?: Promise<Repos> };

export function dbEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return Boolean(env.MONGODB_URI?.trim());
}

/**
 * Who makes the videos: "worker" (AUTOZENLY_RUNNER=worker, needs MONGODB_URI) queues a job
 * that `pnpm worker` picks up; otherwise the web server runs it itself.
 */
export function runner(env: Record<string, string | undefined> = process.env): 'worker' | 'inproc' {
  return env.AUTOZENLY_RUNNER?.trim().toLowerCase() === 'worker' && dbEnabled(env)
    ? 'worker'
    : 'inproc';
}

/** The repos, connecting and creating collections and indexes once per server. */
async function repos(): Promise<Repos | null> {
  if (!dbEnabled()) return null;
  g.__azRepos ??= (async () => {
    const { db } = await connectMongo();
    // Best effort: a hosted database user (Atlas) may not be allowed to change collections.
    // There `pnpm db:setup` creates them once with an admin user, and the app just uses them.
    await ensureSchema(db).catch((err) =>
      console.warn(
        '[db] skipped the schema check (run pnpm db:setup as an admin if collections are missing):',
        err instanceof Error ? err.message : err,
      ),
    );
    return { db, projects: new MongoProjectsRepo(db), jobs: new MongoJobsRepo(db) };
  })();
  try {
    return await g.__azRepos;
  } catch (err) {
    g.__azRepos = undefined; // Try again on the next request (e.g. after pnpm db:up).
    throw err;
  }
}

export async function projectsRepo(): Promise<MongoProjectsRepo | null> {
  return (await repos())?.projects ?? null;
}

/** The database itself (for users and usage counts), or null when MONGODB_URI is not set. */
export async function database(): Promise<Db | null> {
  return (await repos())?.db ?? null;
}

/**
 * Who owns a project folder, as recorded in the database: the user on its queued job, else
 * on its saved project. Null when the database has no record of it (or is not set up).
 */
export async function ownerOfSlug(slug: string): Promise<string | null> {
  const r = await repos();
  if (!r) return null;
  const job = await r.jobs.latestForSlug(slug);
  if (job) return job.userId.toHexString();
  const project = await r.projects.getByLocalSlug(slug);
  return project ? project.userId.toHexString() : null;
}

/**
 * Worker runner: saves the project and queues one "render" job that makes the whole video.
 * Throws if the database can't be reached, since nothing would make the video otherwise.
 * One attempt only: steps already retry inside the run, and a second attempt could spend twice.
 */
export async function queueRun(
  slug: string,
  req: StartInput,
  opts: { live: boolean; maxVoiceChars: number; files: ProjectFiles },
  userId: string,
): Promise<ObjectId> {
  const r = await repos();
  if (!r) throw new Error('MONGODB_URI is not set.');
  const projectId = await saveProject(r.projects, slug, req, userId);
  const job = await r.jobs.enqueue({
    runId: new ObjectId(),
    projectId,
    userId: new ObjectId(userId),
    type: 'render',
    inputHash: slug,
    maxAttempts: 1,
    // The project's files travel with the job, so a worker on another machine (Cloud Run)
    // can rebuild the folder without sharing a disk with the web server.
    payload: {
      slug,
      live: opts.live,
      maxVoiceChars: opts.maxVoiceChars,
      files: opts.files,
    },
  });
  return job._id;
}

/** Code for a queued video whose cloud video maker could not be started. */
export const WORKER_START_FAILED = 'WORKER_START_FAILED';

/**
 * Fails a queued job that nothing will pick up (the cloud video maker didn't start). Returns
 * false when a worker already took the job, i.e. the video is being made after all.
 */
export async function failQueuedJob(jobId: ObjectId, message: string): Promise<boolean> {
  const r = await repos();
  if (!r) return true;
  return r.jobs.failQueued(jobId, { code: WORKER_START_FAILED, message, retryable: true });
}

/** The worker job's state for a project folder, or null when it isn't queued. */
export async function queuedRun(slug: string): Promise<QueuedRun | null> {
  const r = await repos();
  const job = r ? await r.jobs.latestForSlug(slug) : null;
  if (!job) return null;
  const state = job.status === 'cancelled' ? 'failed' : job.status;
  return {
    state,
    ...(job.error?.message ? { error: job.error.message } : {}),
    ...(job.error?.code ? { code: job.error.code } : {}),
    ...(typeof job.result?.video === 'string' ? { video: job.result.video } : {}),
  };
}

/** Saves a project that was just started, with its storyboard versions. */
export async function saveStartedProject(
  slug: string,
  req: StartInput,
  userId: string,
): Promise<void> {
  try {
    const repo = await projectsRepo();
    if (repo) await saveProject(repo, slug, req, userId);
  } catch (err) {
    console.error('[db] could not save the project:', err instanceof Error ? err.message : err);
  }
}

async function saveProject(
  repo: MongoProjectsRepo,
  slug: string,
  req: StartInput,
  userId: string,
): Promise<ObjectId> {
  const doc = await repo.create({
    userId: new ObjectId(userId),
    title: req.storyboard.title,
    input:
      req.mode === 'topic'
        ? { mode: 'topic', topic: req.topic, notes: null }
        : { mode: 'notes', topic: null, notes: req.notes },
    storyboard: req.storyboard,
    versions: (req.versions ?? []).map((v) => ({
      version: v.version,
      label: v.label,
      storyboard: v.storyboard as Storyboard,
      at: Number.isNaN(Date.parse(v.at)) ? undefined : new Date(v.at),
    })),
    localSlug: slug,
  });
  await repo.setStatus(doc._id, 'planning');
  return doc._id;
}

export type ProjectSummary = {
  id: string;
  slug: string | null;
  title: string;
  status: 'running' | 'done' | 'failed' | 'draft';
  scenes: number;
  durationSec: number;
  version: number;
  updatedAt: string;
};

type LocalStatus = { status: 'running' | 'done' | 'failed' } | null;
type StatusOf = (slug: string) => LocalStatus | Promise<LocalStatus>;

/**
 * Lists one user's projects, newest first. A run's live status comes from its folder;
 * once a run has finished, that result is written back to the database.
 */
export async function listProjects(
  userId: string,
  statusOf: StatusOf,
  limit = 24,
): Promise<ProjectSummary[]> {
  const repo = await projectsRepo();
  if (!repo) return [];
  const docs = await repo.listByUser(new ObjectId(userId), { limit });
  return Promise.all(docs.map((d) => summarize(repo, d, statusOf)));
}

async function summarize(
  repo: MongoProjectsRepo,
  d: ProjectDoc,
  statusOf: StatusOf,
): Promise<ProjectSummary> {
  let status: ProjectSummary['status'] =
    d.status === 'ready'
      ? 'done'
      : d.status === 'failed'
        ? 'failed'
        : d.status === 'draft'
          ? 'draft'
          : 'running';
  if (status === 'running' && d.localSlug) {
    const local = (await statusOf(d.localSlug))?.status ?? 'failed';
    if (local !== 'running') {
      await repo.setStatus(d._id, local === 'done' ? 'ready' : 'failed');
      status = local;
    }
  }
  const scenes = d.storyboard?.scenes ?? [];
  return {
    id: d._id.toHexString(),
    slug: d.localSlug ?? null,
    title: d.title,
    status,
    scenes: scenes.length,
    durationSec: Math.round(scenes.reduce((n, s) => n + (s.estDurationSec ?? 0), 0)),
    version: d.version,
    updatedAt: d.updatedAt.toISOString(),
  };
}
