import { readFile, realpath } from 'node:fs/promises';
import { join, resolve, sep } from 'node:path';
import { contentTypeFor, GcsStorage, gcsBucket } from '@autozenly/adapters/gcs';

/** The part of a project's storage this step needs: upload a file from disk, name it. */
export type OutputStore = {
  putFile(key: string, localPath: string, contentType?: string): Promise<void>;
  uri(key: string): string;
};

export type UploadedOutputs = { video: string; thumbnail?: string };

type RenderRecord = { version?: unknown; video?: unknown; thumbnail?: unknown };

/** Where finished videos go (AUTOZENLY_GCS_BUCKET); none means keep them on local disk only. */
export function outputBucket(env: NodeJS.ProcessEnv): string | undefined {
  return env.AUTOZENLY_GCS_BUCKET?.trim() || undefined;
}

/** One project's folder in the bucket: projects/<slug>/output/<slug>-v1.mp4 and so on. */
export function gcsStoreFor(bucket: string) {
  // One client for every project this worker uploads.
  const bucketHandle = gcsBucket(bucket);
  return (slug: string): OutputStore =>
    new GcsStorage({ bucket, prefix: `projects/${slug}`, bucketHandle });
}

/** Real path of a render file; refuses paths (or symlinks) that lead outside the project. */
async function insideDir(dir: string, key: string): Promise<string> {
  const p = resolve(join(dir, key));
  if (!p.startsWith(dir + sep)) throw new Error(`render output escapes the project: ${key}`);
  const [realDir, realFile] = await Promise.all([realpath(dir), realpath(p)]);
  if (!realFile.startsWith(realDir + sep)) {
    throw new Error(`render output escapes the project: ${key}`);
  }
  return realFile;
}

/**
 * After `az make` succeeds, copies the newest render (video, and the thumbnail when there is
 * one) from the project folder to cloud storage. Throws if the project has no render, so a
 * job never reports success without a stored video.
 */
export async function uploadLatestRender(opts: {
  projectsDir: string;
  slug: string;
  storeFor: (slug: string) => OutputStore;
  /** Stops before the next file once aborted (time limit or lost lease). */
  signal?: AbortSignal;
}): Promise<UploadedOutputs> {
  const dir = resolve(opts.projectsDir, opts.slug);
  let renders: RenderRecord[];
  try {
    const state = JSON.parse(await readFile(join(dir, 'state.json'), 'utf8')) as {
      renders?: unknown;
    };
    renders = Array.isArray(state.renders) ? (state.renders as RenderRecord[]) : [];
  } catch (e) {
    throw new Error(
      `Could not read the project's state.json: ${e instanceof Error ? e.message : String(e)}`,
    );
  }
  const last = renders.at(-1);
  if (!last || typeof last.video !== 'string') {
    throw new Error('The run finished but the project has no rendered video to upload.');
  }
  const store = opts.storeFor(opts.slug);
  const keys = [last.video, ...(typeof last.thumbnail === 'string' ? [last.thumbnail] : [])];
  for (const key of keys) {
    opts.signal?.throwIfAborted();
    await store.putFile(key, await insideDir(dir, key), contentTypeFor(key));
  }
  return {
    video: store.uri(last.video),
    ...(typeof last.thumbnail === 'string' ? { thumbnail: store.uri(last.thumbnail) } : {}),
  };
}
