import { createServer } from 'node:http';
import { hostname } from 'node:os';
import { join, resolve } from 'node:path';
import { connectMongo, createMongoRepo } from '@autozenly/repo-mongo';
import { makeVideoHandler, parsePayload, runUntilAborted, uploadLimitMs } from './make-video';
import { gcsStoreFor, outputBucket, uploadLatestRender } from './upload-outputs';
import { startWorker } from './worker';

/**
 * Local entry point (`pnpm worker`). Needs MONGODB_URI. Runs "render" jobs queued by the web
 * app when AUTOZENLY_RUNNER=worker: each one makes a whole video with `pnpm az make`.
 */
// `pnpm --filter @autozenly/worker start` runs from apps/worker.
const ROOT = resolve(process.env.AUTOZENLY_ROOT ?? join(process.cwd(), '..', '..'));
const PROJECTS_DIR = resolve(process.env.AUTOZENLY_PROJECTS_DIR ?? join(ROOT, 'projects'));
/** On SIGTERM, how long to wait for the stopped job to be marked failed before exiting. */
const DEFAULT_SHUTDOWN_GRACE_MS = 8_000;

/**
 * With PORT set (a Cloud Run service), answers health checks on that port. A Cloud Run worker
 * pool or job sets no PORT, so nothing listens.
 */
function startHealthServer(port: string | undefined) {
  const n = Number(port);
  if (!port || !Number.isInteger(n) || n <= 0) return undefined;
  const server = createServer((req, res) => {
    const ok = req.method === 'GET' || req.method === 'HEAD';
    res.writeHead(ok ? 200 : 405, { 'Content-Type': 'application/json' });
    res.end(ok ? JSON.stringify({ ok: true, service: 'autozenly-worker' }) : '');
  });
  server.listen(n, '0.0.0.0', () => console.log(`[worker] health checks on port ${n}`));
  return server;
}

async function main() {
  const { db, client } = await connectMongo();
  const repo = createMongoRepo(db);
  const owner = `${hostname()}-${process.pid}`;
  // With AUTOZENLY_GCS_BUCKET set, each finished video is also copied to Cloud Storage.
  const bucket = outputBucket(process.env);
  const afterRun = bucket
    ? (() => {
        const storeFor = gcsStoreFor(bucket);
        return (slug: string, signal: AbortSignal) =>
          uploadLatestRender({ projectsDir: PROJECTS_DIR, slug, storeFor, signal });
      })()
    : undefined;
  const worker = startWorker({
    store: repo.jobs,
    handlers: {
      render: makeVideoHandler({
        root: ROOT,
        projectsDir: PROJECTS_DIR,
        ...(afterRun ? { afterRun } : {}),
      }),
    },
    // A whole video can take minutes; the heartbeat keeps extending this lease.
    leaseMs: 60_000,
    owner,
    log: (m) => console.log(`[worker] ${m}`),
    // AUTOZENLY_EXIT_WHEN_IDLE=1 (Cloud Run job): make the waiting videos, then exit, so
    // nothing runs (or costs) between videos. The web app starts a new run for each video.
    exitWhenIdle: process.env.AUTOZENLY_EXIT_WHEN_IDLE === '1',
  });
  console.log(`[worker] ${owner} started${bucket ? `; videos are saved to gs://${bucket}` : ''}`);

  const health = startHealthServer(process.env.PORT);

  let stopping = false;
  let stoppingNow = false;
  const finish = async (code: number) => {
    health?.close();
    await client.close().catch(() => {});
    process.exit(code);
  };
  // Stops the current job now, marks it failed (WORKER_STOPPED, so it never stays "running"
  // and is never spent twice), then exits. Gives up waiting after the grace time.
  const stopNow = async (code: number) => {
    if (stoppingNow) return;
    stoppingNow = true;
    stopping = true;
    const n = Number(process.env.AUTOZENLY_SHUTDOWN_GRACE_MS);
    const grace = Number.isFinite(n) && n > 0 ? n : DEFAULT_SHUTDOWN_GRACE_MS;
    await Promise.race([
      worker.stop({ now: true }),
      new Promise((r) => setTimeout(r, grace).unref()),
    ]);
    await finish(code);
  };
  // Ctrl-C (local): finish the current job first; a second Ctrl-C stops it now.
  process.on('SIGINT', async () => {
    if (stopping) {
      console.log('[worker] stopping the current job now');
      await stopNow(130);
      return;
    }
    stopping = true;
    console.log('[worker] stopping after the current job (Ctrl-C again to stop it now)');
    await worker.stop();
    if (!stoppingNow) await finish(0);
  });
  // SIGTERM (Docker stop, Cloud Run): only a few seconds are left, so stop the current job now.
  process.on('SIGTERM', async () => {
    if (stoppingNow) return;
    console.log('[worker] SIGTERM: stopping the current job and exiting');
    await stopNow(0);
  });
  // Ends by itself only with exitWhenIdle; a signal-driven stop exits through the handlers.
  const { failed } = await worker.done;
  if (!stopping) await finish(failed ? 1 : 0);
}

/**
 * `pnpm worker upload <slug>`: saves an already-made video to the bucket again, within the
 * same time limit as the job, then marks that project's failed upload job as succeeded.
 */
async function retryUpload(slugArg: string | undefined) {
  const bucket = outputBucket(process.env);
  if (!bucket) throw new Error('Set AUTOZENLY_GCS_BUCKET to upload videos.');
  const { slug } = parsePayload({ slug: slugArg });
  const storeFor = gcsStoreFor(bucket);
  const out = await runUntilAborted(
    (signal) => uploadLatestRender({ projectsDir: PROJECTS_DIR, slug, storeFor, signal }),
    new AbortController().signal,
    uploadLimitMs(process.env),
  ).catch((err) => {
    throw new Error(`Upload failed: ${err instanceof Error ? err.message : String(err)}`);
  });
  console.log(`[worker] uploaded ${out.video}${out.thumbnail ? ` and ${out.thumbnail}` : ''}`);
  if (!process.env.MONGODB_URI?.trim()) return;
  const { db, client } = await connectMongo();
  try {
    const cleared = await createMongoRepo(db).jobs.markUploadRetried(slug, out);
    console.log(
      cleared
        ? `[worker] marked the failed upload job for ${slug} as succeeded`
        : `[worker] no failed upload job for ${slug} to update`,
    );
  } finally {
    await client.close();
  }
}

const [command, arg] = process.argv.slice(2);
(command === 'upload' ? retryUpload(arg).then(() => process.exit(0)) : main()).catch((err) => {
  console.error(`[worker] ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
