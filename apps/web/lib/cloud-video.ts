import { GcsStorage, gcsBucket } from '@autozenly/adapters/gcs';
import { vercelAuthClient } from './cloud-worker';

/** How long a link to a finished video works (it is made fresh on every request). */
const LINK_TTL_SEC = 15 * 60;

type Env = Record<string, string | undefined>;

/**
 * The object name of a project's finished video, if `uri` points at one in our bucket:
 * gs://<AUTOZENLY_GCS_BUCKET>/projects/<slug>/output/<name>.mp4. Anything else is refused,
 * so a job result can never make this server sign a link to some other file.
 */
export function videoObject(uri: string, slug: string, env: Env = process.env): string | null {
  const bucket = env.AUTOZENLY_GCS_BUCKET?.trim();
  if (!bucket) return null;
  const prefix = `gs://${bucket}/`;
  if (!uri.startsWith(prefix)) return null;
  const object = uri.slice(prefix.length);
  const parts = object.split('/');
  if (
    parts.length !== 4 ||
    parts[0] !== 'projects' ||
    parts[1] !== slug ||
    parts[2] !== 'output' ||
    !/^[a-z0-9-]+\.mp4$/.test(parts[3] ?? '')
  ) {
    return null;
  }
  return object;
}

// One client per bucket for the life of the server process.
const stores = new Map<string, GcsStorage>();
function storeFor(bucket: string, env: Env): GcsStorage {
  let store = stores.get(bucket);
  if (!store) {
    const authClient = vercelAuthClient(env) ?? undefined;
    store = new GcsStorage({ bucket, bucketHandle: gcsBucket(bucket, { authClient }) });
    stores.set(bucket, store);
  }
  return store;
}

/** A short-lived link to a video in the private bucket. */
export async function signedVideoUrl(object: string, env: Env = process.env): Promise<string> {
  const bucket = env.AUTOZENLY_GCS_BUCKET?.trim();
  if (!bucket) throw new Error('AUTOZENLY_GCS_BUCKET is not set.');
  return storeFor(bucket, env).signedUrl(object, LINK_TTL_SEC);
}
