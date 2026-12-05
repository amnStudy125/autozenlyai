import type { Storage } from '@autozenly/core';
import { Storage as GcsClient, type StorageOptions } from '@google-cloud/storage';

/** The few Cloud Storage calls this adapter uses; tests pass a fake with the same shape. */
export type GcsFileHandle = {
  save(data: Uint8Array, options: { contentType?: string; resumable: boolean }): Promise<void>;
  download(): Promise<[Uint8Array]>;
  exists(): Promise<[boolean]>;
  getMetadata(): Promise<[{ size?: string | number }]>;
  getSignedUrl(cfg: { version: 'v4'; action: 'read'; expires: number }): Promise<[string]>;
  delete(options: { ignoreNotFound: boolean }): Promise<unknown>;
};

export type GcsBucketHandle = {
  name: string;
  file(name: string): GcsFileHandle;
  upload(
    localPath: string,
    options: { destination: string; contentType?: string; resumable: boolean },
  ): Promise<unknown>;
};

export type GcsStorageOptions = {
  /** Bucket name, e.g. "autozenly-dev-videos". */
  bucket: string;
  /** Folder inside the bucket that every key lives under, e.g. "projects/<slug>". */
  prefix?: string;
  /** A bucket handle to reuse (one client for many projects), or a stand-in in tests. */
  bucketHandle?: GcsBucketHandle;
};

/** How long the Cloud Storage client keeps retrying one call before giving up (seconds). */
export const GCS_RETRY_TOTAL_SEC = 240;

/**
 * A handle on one bucket using Application Default Credentials, or `authClient` when given
 * (e.g. Vercel's OIDC sign-in). Create it once and pass it as `bucketHandle` so every project
 * shares the same client.
 */
export function gcsBucket(
  name: string,
  opts: { authClient?: StorageOptions['authClient'] } = {},
): GcsBucketHandle {
  const client = new GcsClient({
    retryOptions: { totalTimeout: GCS_RETRY_TOTAL_SEC },
    ...(opts.authClient ? { authClient: opts.authClient } : {}),
  });
  return client.bucket(name) as unknown as GcsBucketHandle;
}

/** Longest signed link we hand out (V4 signed URLs allow at most 7 days). */
const MAX_SIGNED_URL_SEC = 7 * 24 * 60 * 60;

function isNotFound(e: unknown): boolean {
  return (e as { code?: unknown })?.code === 404;
}

/**
 * Cloud Storage version of the Storage port. Keys are the same relative paths the local
 * adapter uses (e.g. "output/<slug>-v1.mp4"); they are stored under `prefix` in one bucket.
 * The bucket is private: files are only shared through short-lived signed URLs.
 */
export class GcsStorage implements Storage {
  readonly bucketName: string;
  readonly prefix: string;
  private readonly bucket: GcsBucketHandle;

  constructor(opts: GcsStorageOptions) {
    if (!opts.bucket.trim()) throw new Error('GcsStorage needs a bucket name.');
    this.bucketName = opts.bucket;
    this.prefix = normalizePrefix(opts.prefix ?? '');
    this.bucket = opts.bucketHandle ?? gcsBucket(opts.bucket);
  }

  /** Object name for a key; refuses keys that are empty, absolute or climb out with "..". */
  objectName(key: string): string {
    const parts = key.split('/');
    if (
      !key ||
      key.startsWith('/') ||
      key.includes('\\') ||
      parts.some((p) => p === '' || p === '.' || p === '..')
    ) {
      throw new Error(`invalid storage key: ${key}`);
    }
    return this.prefix ? `${this.prefix}/${key}` : key;
  }

  /** gs:// address of a key, for logs and job results. */
  uri(key: string): string {
    return `gs://${this.bucketName}/${this.objectName(key)}`;
  }

  async put(key: string, body: Uint8Array, contentType?: string): Promise<void> {
    await this.bucket
      .file(this.objectName(key))
      .save(body, { ...(contentType ? { contentType } : {}), resumable: false });
  }

  /** Uploads a file from disk without reading it all into memory (finished videos). */
  async putFile(key: string, localPath: string, contentType?: string): Promise<void> {
    await this.bucket.upload(localPath, {
      destination: this.objectName(key),
      ...(contentType ? { contentType } : {}),
      resumable: true,
    });
  }

  async get(key: string): Promise<Uint8Array | null> {
    try {
      const [data] = await this.bucket.file(this.objectName(key)).download();
      return new Uint8Array(data);
    } catch (e) {
      if (isNotFound(e)) return null;
      throw e;
    }
  }

  async exists(key: string): Promise<boolean> {
    const [found] = await this.bucket.file(this.objectName(key)).exists();
    return found;
  }

  async size(key: string): Promise<number | null> {
    try {
      const [meta] = await this.bucket.file(this.objectName(key)).getMetadata();
      const n = Number(meta.size);
      return Number.isFinite(n) ? n : null;
    } catch (e) {
      if (isNotFound(e)) return null;
      throw e;
    }
  }

  async signedUrl(key: string, ttlSec: number): Promise<string> {
    const ttl = Math.min(Math.max(1, Math.floor(ttlSec)), MAX_SIGNED_URL_SEC);
    const [url] = await this.bucket.file(this.objectName(key)).getSignedUrl({
      version: 'v4',
      action: 'read',
      expires: Date.now() + ttl * 1000,
    });
    return url;
  }

  async delete(key: string): Promise<void> {
    await this.bucket.file(this.objectName(key)).delete({ ignoreNotFound: true });
  }
}

function normalizePrefix(prefix: string): string {
  const trimmed = prefix.replace(/^\/+|\/+$/g, '');
  if (!trimmed) return '';
  if (trimmed.split('/').some((p) => p === '' || p === '.' || p === '..')) {
    throw new Error(`invalid storage prefix: ${prefix}`);
  }
  return trimmed;
}

/** Content type for the files a render produces. */
export function contentTypeFor(key: string): string | undefined {
  const lower = key.toLowerCase();
  if (lower.endsWith('.mp4')) return 'video/mp4';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.json')) return 'application/json';
  return undefined;
}
