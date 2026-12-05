import { describe, expect, it } from 'vitest';
import {
  contentTypeFor,
  type GcsBucketHandle,
  type GcsFileHandle,
  GcsStorage,
} from '../src/gcs-storage';

/** In-memory bucket with the same calls the adapter makes. */
function fakeBucket() {
  const objects = new Map<string, { data: Uint8Array; contentType?: string }>();
  const calls: string[] = [];
  const notFound = () => Object.assign(new Error('No such object'), { code: 404 });
  const bucket: GcsBucketHandle = {
    name: 'test-bucket',
    file(name: string): GcsFileHandle {
      return {
        async save(data, options) {
          calls.push(`save ${name} resumable=${options.resumable}`);
          objects.set(name, {
            data,
            ...(options.contentType ? { contentType: options.contentType } : {}),
          });
        },
        async download() {
          const o = objects.get(name);
          if (!o) throw notFound();
          return [o.data];
        },
        async exists() {
          return [objects.has(name)];
        },
        async getMetadata() {
          const o = objects.get(name);
          if (!o) throw notFound();
          return [{ size: String(o.data.byteLength) }];
        },
        async getSignedUrl(cfg) {
          calls.push(`sign ${name} ${cfg.version} ${cfg.action} ${cfg.expires}`);
          return [`https://signed.example/${name}?exp=${cfg.expires}`];
        },
        async delete(options) {
          calls.push(`delete ${name} ignoreNotFound=${options.ignoreNotFound}`);
          objects.delete(name);
        },
      };
    },
    async upload(localPath, options) {
      calls.push(`upload ${localPath} -> ${options.destination} ${options.contentType ?? ''}`);
      objects.set(options.destination, { data: new Uint8Array([1, 2, 3]) });
    },
  };
  return { bucket, objects, calls };
}

const bytes = (s: string) => new TextEncoder().encode(s);

describe('GcsStorage', () => {
  it('stores keys under the prefix and reads them back', async () => {
    const { bucket, objects } = fakeBucket();
    const s = new GcsStorage({ bucket: 'b', prefix: '/projects/web-x/', bucketHandle: bucket });
    await s.put('output/a.json', bytes('{"a":1}'), 'application/json');
    expect([...objects.keys()]).toEqual(['projects/web-x/output/a.json']);
    expect(objects.get('projects/web-x/output/a.json')?.contentType).toBe('application/json');
    expect(new TextDecoder().decode((await s.get('output/a.json')) ?? undefined)).toBe('{"a":1}');
    expect(await s.exists('output/a.json')).toBe(true);
    expect(await s.size('output/a.json')).toBe(7);
    expect(s.uri('output/a.json')).toBe('gs://b/projects/web-x/output/a.json');
  });

  it('returns null or false for missing objects', async () => {
    const { bucket } = fakeBucket();
    const s = new GcsStorage({ bucket: 'b', bucketHandle: bucket });
    expect(await s.get('nope.mp4')).toBeNull();
    expect(await s.size('nope.mp4')).toBeNull();
    expect(await s.exists('nope.mp4')).toBe(false);
  });

  it('passes other errors through', async () => {
    const { bucket } = fakeBucket();
    const broken: GcsBucketHandle = {
      ...bucket,
      file: (name) => ({
        ...bucket.file(name),
        download: async () => {
          throw Object.assign(new Error('forbidden'), { code: 403 });
        },
      }),
    };
    const s = new GcsStorage({ bucket: 'b', bucketHandle: broken });
    await expect(s.get('x.mp4')).rejects.toThrow('forbidden');
  });

  it('uploads files from disk resumably with a content type', async () => {
    const { bucket, calls } = fakeBucket();
    const s = new GcsStorage({ bucket: 'b', prefix: 'projects/web-x', bucketHandle: bucket });
    await s.putFile('output/v1.mp4', '/tmp/v1.mp4', 'video/mp4');
    expect(calls).toEqual(['upload /tmp/v1.mp4 -> projects/web-x/output/v1.mp4 video/mp4']);
  });

  it('signs read links for at most 7 days', async () => {
    const { bucket, calls } = fakeBucket();
    const s = new GcsStorage({ bucket: 'b', bucketHandle: bucket });
    const before = Date.now();
    await s.signedUrl('v.mp4', 60);
    await s.signedUrl('v.mp4', 365 * 24 * 3600);
    const expiries = calls.map((c) => Number(c.split(' ').at(-1)));
    expect(calls[0]).toContain('sign v.mp4 v4 read');
    expect(expiries[0]).toBeGreaterThanOrEqual(before + 60_000);
    expect(expiries[0]).toBeLessThan(before + 61_000 + 1000);
    expect(expiries[1]).toBeLessThanOrEqual(Date.now() + 7 * 24 * 3600 * 1000);
  });

  it('deletes without failing on missing objects', async () => {
    const { bucket, calls } = fakeBucket();
    const s = new GcsStorage({ bucket: 'b', bucketHandle: bucket });
    await s.delete('gone.mp4');
    expect(calls).toEqual(['delete gone.mp4 ignoreNotFound=true']);
  });

  it('refuses unsafe keys and prefixes', () => {
    const { bucket } = fakeBucket();
    const s = new GcsStorage({ bucket: 'b', prefix: 'projects/web-x', bucketHandle: bucket });
    for (const bad of ['', '/abs.mp4', '../x.mp4', 'a/../../x', 'a//b', 'a\\b', './a']) {
      expect(() => s.objectName(bad)).toThrow(/invalid storage key/);
    }
    expect(() => new GcsStorage({ bucket: 'b', prefix: 'a/../b', bucketHandle: bucket })).toThrow(
      /invalid storage prefix/,
    );
    expect(() => new GcsStorage({ bucket: ' ', bucketHandle: bucket })).toThrow(/bucket name/);
  });
});

describe('contentTypeFor', () => {
  it('knows render outputs', () => {
    expect(contentTypeFor('output/a.mp4')).toBe('video/mp4');
    expect(contentTypeFor('output/a.JPG')).toBe('image/jpeg');
    expect(contentTypeFor('x.bin')).toBeUndefined();
  });
});
