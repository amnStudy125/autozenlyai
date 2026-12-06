import { Settings } from '@autozenly/core';
import { Storyboard } from '@autozenly/pipeline';
import { startWorkerJob, workerJobName } from '../../../lib/cloud-worker';
import {
  JobBusyError,
  jobStatus,
  type StartInput,
  startJob,
  type VersionEntry,
  writeProject,
} from '../../../lib/jobs';
import { capError, crossSiteError, estimateRun, liveStatus } from '../../../lib/live';
import { type LiveSlot, liveUsageStore, takeLiveVideo } from '../../../lib/live-limit';
import { writeOwner } from '../../../lib/ownership';
import {
  database,
  dbEnabled,
  failQueuedJob,
  listProjects,
  queuedRun,
  queueRun,
  runner,
  saveStartedProject,
} from '../../../lib/projects-db';
import { requireApiUser } from '../../../lib/session';

function parseVersions(raw: unknown): VersionEntry[] | null {
  if (!Array.isArray(raw) || raw.length > 20) return null;
  const out: VersionEntry[] = [];
  for (const item of raw) {
    if (typeof item !== 'object' || item === null || Array.isArray(item)) return null;
    const rec = item as Record<string, unknown>;
    const version = rec.version;
    const label = typeof rec.label === 'string' ? rec.label.trim() : '';
    const at = typeof rec.at === 'string' ? rec.at : '';
    if (
      typeof version !== 'number' ||
      !Number.isInteger(version) ||
      version < 1 ||
      label.length < 1 ||
      label.length > 300 ||
      at.length < 1 ||
      at.length > 60
    ) {
      return null;
    }
    const sb = Storyboard.safeParse(rec.storyboard);
    if (!sb.success) return null;
    out.push({ version, label, at, storyboard: sb.data });
  }
  return out;
}

function fail(status: number, code: string, message: string) {
  return Response.json({ error: { code, message } }, { status });
}

/**
 * Starts a video run for an edited storyboard: live when AUTOZENLY_LIVE=1 and the keys are
 * set, otherwise offline. Returns the project slug to poll and the run's estimate.
 */
export async function POST(request: Request) {
  const crossSite = crossSiteError(request.headers);
  if (crossSite) {
    return Response.json({ error: { code: 'FORBIDDEN', message: crossSite } }, { status: 403 });
  }
  const signedIn = await requireApiUser();
  if ('response' in signedIn) return signedIn.response;
  const { user } = signedIn;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return fail(400, 'BAD_REQUEST', 'Expected a JSON body.');
  }
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    return fail(400, 'BAD_REQUEST', 'Expected a JSON object.');
  }
  const data = body as Record<string, unknown>;

  const mode = data.mode;
  if (mode !== 'topic' && mode !== 'notes') {
    return fail(400, 'BAD_REQUEST', 'mode must be "topic" or "notes".');
  }
  const text = typeof data[mode] === 'string' ? (data[mode] as string).trim() : '';
  const min = mode === 'topic' ? 3 : 1;
  const max = mode === 'topic' ? 200 : 8000;
  if (text.length < min || text.length > max) {
    return fail(400, 'BAD_REQUEST', `${mode} must be ${min}–${max} characters.`);
  }

  const settings = Settings.safeParse(data.settings);
  if (!settings.success) return fail(400, 'BAD_REQUEST', 'settings are not valid.');
  const storyboard = Storyboard.safeParse(data.storyboard);
  if (!storyboard.success) {
    const message = storyboard.error.issues
      .slice(0, 5)
      .map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`)
      .join('\n');
    return fail(400, 'BAD_REQUEST', `storyboard is not valid:\n${message}`);
  }

  let versions: VersionEntry[] | undefined;
  if (data.versions !== undefined) {
    const parsedVersions = parseVersions(data.versions);
    if (!parsedVersions) {
      return fail(400, 'BAD_REQUEST', 'versions are not valid.');
    }
    versions = parsedVersions;
  }

  // Live runs spend real credits: only signed-in users on the allow-list get here (above).
  const status = liveStatus();
  const estimate = estimateRun(storyboard.data, status);
  const overCap = capError(estimate, status);
  if (overCap) return fail(400, 'OVER_LIMIT', overCap);
  if (status.live && data.confirmLive !== true) {
    return Response.json(
      {
        error: {
          code: 'CONFIRM_LIVE',
          message: 'This run uses real credits. Confirm to go ahead.',
        },
        estimate,
      },
      { status: 409 },
    );
  }

  // Counted only once the run is confirmed, and given back if it then fails to start.
  let slot: LiveSlot | null = null;
  if (status.live) {
    try {
      slot = await takeLiveVideo(liveUsageStore(dbEnabled() ? await database() : null), user.id);
    } catch (err) {
      console.error(
        '[api/projects] could not check the daily live limit:',
        err instanceof Error ? err.message : err,
      );
      return fail(
        503,
        'DB_UNAVAILABLE',
        'Could not check your daily limit. Try again in a minute.',
      );
    }
    if (!slot.ok) return fail(429, 'LIVE_DAILY_LIMIT', slot.message);
  }
  const releaseSlot = async () => {
    if (slot?.ok) {
      await slot
        .release()
        .catch((err) =>
          console.error(
            '[api/projects] could not give back the live slot:',
            err instanceof Error ? err.message : err,
          ),
        );
    }
  };

  try {
    const startInput: StartInput =
      mode === 'topic'
        ? { mode, topic: text, settings: settings.data, storyboard: storyboard.data, versions }
        : { mode, notes: text, settings: settings.data, storyboard: storyboard.data, versions };
    const runOpts = { live: status.live, maxVoiceChars: status.maxVoiceChars };
    if (runner() === 'worker') {
      // Queued for `pnpm worker`; the database must be up, or nothing would make the video.
      const { slug, files } = writeProject(startInput);
      writeOwner(slug, user.id);
      let jobId: Awaited<ReturnType<typeof queueRun>>;
      try {
        jobId = await queueRun(slug, startInput, { ...runOpts, files }, user.id);
      } catch (err) {
        console.error(
          '[api/projects] could not queue the run:',
          err instanceof Error ? err.message : err,
        );
        await releaseSlot();
        return fail(
          503,
          'DB_UNAVAILABLE',
          'Could not queue the video. Is the database running? Try: pnpm db:up',
        );
      }
      // With a cloud video maker set up, start a run of it now; it stops when no videos are left.
      try {
        const jobName = workerJobName();
        if (jobName) await startWorkerJob(jobName);
      } catch (err) {
        // Details (which may name the project or account) go to the logs only.
        console.error(
          '[api/projects] could not start the cloud video maker:',
          err instanceof Error ? err.message : err,
        );
        // A run started for an earlier video (or this start, if it timed out after Google
        // accepted it) may already have taken the job. Then the video is being made: report
        // success, so nobody clicks again and pays twice.
        const failed = await failQueuedJob(
          jobId,
          'The video maker could not be started. Please try again in a minute.',
        ).catch((e) => {
          console.error('[api/projects] could not mark the job failed:', e);
          return true;
        });
        if (failed) {
          await releaseSlot();
          return fail(
            503,
            'WORKER_START_FAILED',
            'Could not start the video maker. Please try again in a minute.',
          );
        }
      }
      return Response.json({ slug, live: status.live, estimate, queued: true }, { status: 202 });
    }
    const slug = startJob(startInput, runOpts);
    // The run has started (and is counted), so a failure here is only logged.
    try {
      writeOwner(slug, user.id);
    } catch (err) {
      console.error('[api/projects] could not record the owner:', err);
    }
    // Not awaited: a slow or stopped database must never delay the run starting.
    void saveStartedProject(slug, startInput, user.id);
    return Response.json({ slug, live: status.live, estimate }, { status: 202 });
  } catch (err) {
    await releaseSlot();
    if (err instanceof JobBusyError) return fail(409, 'BUSY', err.message);
    console.error('[api/projects] failed to start job:', err);
    return fail(500, 'INTERNAL', 'Could not start the run.');
  }
}

/** The signed-in user's saved projects, newest first (empty when no database is set up). */
export async function GET() {
  const signedIn = await requireApiUser();
  if ('response' in signedIn) return signedIn.response;
  if (!dbEnabled()) return Response.json({ db: false, projects: [] });
  try {
    const viaWorker = runner() === 'worker';
    const projects = await listProjects(signedIn.user.id, async (slug) =>
      jobStatus(slug, viaWorker ? await queuedRun(slug) : undefined),
    );
    return Response.json({ db: true, projects }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    console.error(
      '[api/projects] could not list projects:',
      err instanceof Error ? err.message : err,
    );
    return fail(
      503,
      'DB_UNAVAILABLE',
      'Could not reach the database. Is it running? Try: pnpm db:up',
    );
  }
}
