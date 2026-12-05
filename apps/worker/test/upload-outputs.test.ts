import { mkdir, mkdtemp, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { type OutputStore, outputBucket, uploadLatestRender } from '../src/upload-outputs';

const SLUG = 'web-abc123-0a1b2c';

function fakeStore() {
  const uploads: { key: string; localPath: string; contentType?: string }[] = [];
  const store: OutputStore = {
    async putFile(key, localPath, contentType) {
      uploads.push({ key, localPath, ...(contentType ? { contentType } : {}) });
    },
    uri: (key) => `gs://bucket/projects/${SLUG}/${key}`,
  };
  return { store, uploads };
}

let dir: string;
beforeEach(async () => {
  dir = await realpath(await mkdtemp(join(tmpdir(), 'az-upload-')));
  await mkdir(join(dir, SLUG, 'output'), { recursive: true });
  for (const v of [1, 2]) {
    await writeFile(join(dir, SLUG, 'output', `${SLUG}-v${v}.mp4`), 'video');
    await writeFile(join(dir, SLUG, 'output', `${SLUG}-v${v}.jpg`), 'thumb');
  }
});
afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

async function writeState(renders: unknown) {
  await writeFile(join(dir, SLUG, 'state.json'), JSON.stringify({ slug: SLUG, renders }));
}

describe('outputBucket', () => {
  it('is off unless AUTOZENLY_GCS_BUCKET is set', () => {
    expect(outputBucket({})).toBeUndefined();
    expect(outputBucket({ AUTOZENLY_GCS_BUCKET: '  ' })).toBeUndefined();
    expect(outputBucket({ AUTOZENLY_GCS_BUCKET: ' my-bucket ' })).toBe('my-bucket');
  });
});

describe('uploadLatestRender', () => {
  it('uploads the newest video and thumbnail with content types', async () => {
    await writeState([
      { version: 1, video: `output/${SLUG}-v1.mp4`, thumbnail: `output/${SLUG}-v1.jpg` },
      { version: 2, video: `output/${SLUG}-v2.mp4`, thumbnail: `output/${SLUG}-v2.jpg` },
    ]);
    const { store, uploads } = fakeStore();
    const out = await uploadLatestRender({ projectsDir: dir, slug: SLUG, storeFor: () => store });
    expect(uploads).toEqual([
      {
        key: `output/${SLUG}-v2.mp4`,
        localPath: join(dir, SLUG, 'output', `${SLUG}-v2.mp4`),
        contentType: 'video/mp4',
      },
      {
        key: `output/${SLUG}-v2.jpg`,
        localPath: join(dir, SLUG, 'output', `${SLUG}-v2.jpg`),
        contentType: 'image/jpeg',
      },
    ]);
    expect(out).toEqual({
      video: `gs://bucket/projects/${SLUG}/output/${SLUG}-v2.mp4`,
      thumbnail: `gs://bucket/projects/${SLUG}/output/${SLUG}-v2.jpg`,
    });
  });

  it('uploads only the video when the thumbnail failed', async () => {
    await writeState([{ version: 1, video: `output/${SLUG}-v1.mp4` }]);
    const { store, uploads } = fakeStore();
    const out = await uploadLatestRender({ projectsDir: dir, slug: SLUG, storeFor: () => store });
    expect(uploads.map((u) => u.key)).toEqual([`output/${SLUG}-v1.mp4`]);
    expect(out).toEqual({ video: `gs://bucket/projects/${SLUG}/output/${SLUG}-v1.mp4` });
  });

  it('fails when there is no render to upload', async () => {
    await writeState([]);
    const { store } = fakeStore();
    await expect(
      uploadLatestRender({ projectsDir: dir, slug: SLUG, storeFor: () => store }),
    ).rejects.toThrow(/no rendered video/);
  });

  it('fails when state.json is missing', async () => {
    const { store } = fakeStore();
    await expect(
      uploadLatestRender({ projectsDir: dir, slug: SLUG, storeFor: () => store }),
    ).rejects.toThrow(/state\.json/);
  });

  it('refuses a render path that points outside the project folder', async () => {
    await writeState([{ version: 1, video: '../../etc/passwd' }]);
    const { store, uploads } = fakeStore();
    await expect(
      uploadLatestRender({ projectsDir: dir, slug: SLUG, storeFor: () => store }),
    ).rejects.toThrow(/escapes the project/);
    expect(uploads).toEqual([]);
  });

  it('refuses a symlink that leads outside the project folder', async () => {
    const outside = join(dir, 'secret.txt');
    await writeFile(outside, 'secret');
    await symlink(outside, join(dir, SLUG, 'output', 'link.mp4'));
    await writeState([{ version: 1, video: 'output/link.mp4' }]);
    const { store, uploads } = fakeStore();
    await expect(
      uploadLatestRender({ projectsDir: dir, slug: SLUG, storeFor: () => store }),
    ).rejects.toThrow(/escapes the project/);
    expect(uploads).toEqual([]);
  });

  it('stops before uploading once the signal is aborted', async () => {
    await writeState([{ version: 1, video: `output/${SLUG}-v1.mp4` }]);
    const { store, uploads } = fakeStore();
    const abort = new AbortController();
    abort.abort(new Error('time is up'));
    await expect(
      uploadLatestRender({
        projectsDir: dir,
        slug: SLUG,
        storeFor: () => store,
        signal: abort.signal,
      }),
    ).rejects.toThrow('time is up');
    expect(uploads).toEqual([]);
  });
});
