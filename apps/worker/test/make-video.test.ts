import { EventEmitter } from 'node:events';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ObjectId } from 'mongodb';
import { describe, expect, it } from 'vitest';
import {
  applyWorkerLimits,
  makeCommand,
  makeVideoHandler,
  parsePayload,
  prepareProjectFolder,
} from '../src/make-video';

const SLUG = 'web-abc123-0a1b2c';
// A projects folder where SLUG already has its files (worker on the web app's computer).
const PDIR = mkdtempSync(join(tmpdir(), 'az-worker-'));
mkdirSync(join(PDIR, SLUG));
writeFileSync(join(PDIR, SLUG, 'input.json'), '{}\n');
const FILES = { input: { mode: 'topic', topic: 'Tea' }, storyboard: { title: 'Tea', scenes: [] } };

describe('parsePayload', () => {
  it('accepts a valid slug and fills defaults', () => {
    expect(parsePayload({ slug: SLUG })).toEqual({ slug: SLUG, live: false, maxVoiceChars: 1500 });
  });
  it('rejects a missing or unsafe slug', () => {
    expect(() => parsePayload({})).toThrow(/slug/);
    expect(() => parsePayload({ slug: '../etc' })).toThrow(/slug/);
  });
  it('keeps project files carried in the job', () => {
    expect(parsePayload({ slug: SLUG, files: FILES }).files).toEqual(FILES);
  });
  it('rejects project files that are malformed or too large', () => {
    expect(() => parsePayload({ slug: SLUG, files: { input: {} } })).toThrow(/storyboard/);
    expect(() => parsePayload({ slug: SLUG, files: { input: [], storyboard: {} } })).toThrow();
    const big = { input: {}, storyboard: { text: 'x'.repeat(1024 * 1024) } };
    expect(() => parsePayload({ slug: SLUG, files: big })).toThrow(/too large/);
  });
});

describe('prepareProjectFolder', () => {
  const p = { slug: SLUG, live: false, maxVoiceChars: 1500 };
  it('leaves a folder that is already there alone', () => {
    expect(prepareProjectFolder(PDIR, { ...p, files: FILES })).toBe('found');
    expect(readFileSync(join(PDIR, SLUG, 'input.json'), 'utf8')).toBe('{}\n');
  });
  it('rebuilds a missing folder from the job', () => {
    const dir = mkdtempSync(join(tmpdir(), 'az-worker-'));
    expect(prepareProjectFolder(dir, { ...p, files: FILES })).toBe('written');
    expect(JSON.parse(readFileSync(join(dir, SLUG, 'input.json'), 'utf8'))).toEqual(FILES.input);
    expect(JSON.parse(readFileSync(join(dir, SLUG, 'storyboard.json'), 'utf8'))).toEqual(
      FILES.storyboard,
    );
  });
  it('fails without retry when the folder is missing and the job has no files', () => {
    const dir = mkdtempSync(join(tmpdir(), 'az-worker-'));
    expect(() => prepareProjectFolder(dir, p)).toThrow(
      expect.objectContaining({ code: 'PROJECT_MISSING', retryable: false }),
    );
    expect(existsSync(join(dir, SLUG))).toBe(false);
  });
});

describe('makeCommand', () => {
  it('runs offline with stand-ins', () => {
    const { args, env } = makeCommand({ slug: SLUG, live: false, maxVoiceChars: 1500 }, {}, '/p');
    expect(args).toEqual(['-s', 'az', 'make', SLUG, '--offline']);
    expect(env.AUTOZENLY_OFFLINE).toBe('1');
    expect(env.AUTOZENLY_PROJECTS_DIR).toBe('/p');
  });
  it('runs live with the voice cap and no pictures', () => {
    const { args, env } = makeCommand(
      { slug: SLUG, live: true, maxVoiceChars: 800 },
      { AUTOZENLY_OFFLINE: '1', IMAGE_PROVIDER: 'higgsfield' },
      '/p',
    );
    expect(args).toEqual(['-s', 'az', 'make', SLUG]);
    expect(env.AUTOZENLY_OFFLINE).toBeUndefined();
    expect(env.AUTOZENLY_VOICE_CHAR_CAP).toBe('800');
    expect(env.IMAGE_PROVIDER).toBe('none');
  });
});

function fakeChild() {
  const child = new EventEmitter() as EventEmitter & {
    stderr: EventEmitter;
    pid?: number;
    kill: () => void;
  };
  child.stderr = new EventEmitter();
  child.kill = () => child.emit('exit', null, 'SIGTERM');
  return child;
}

const job = (payload: unknown) => ({ _id: new ObjectId(), type: 'render', payload }) as never;

describe('makeVideoHandler', () => {
  it('resolves when az make exits 0', async () => {
    const child = fakeChild();
    const h = makeVideoHandler({ root: '/r', projectsDir: PDIR, spawnFn: (() => child) as never });
    const p = h({
      job: job({ slug: SLUG }),
      signal: new AbortController().signal,
      progress: () => {},
    });
    child.emit('exit', 0, null);
    await expect(p).resolves.toEqual({ slug: SLUG });
  });

  it('writes the project files before az make starts, when the folder is missing', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'az-worker-'));
    const child = fakeChild();
    let seenAtSpawn = false;
    const h = makeVideoHandler({
      root: '/r',
      projectsDir: dir,
      spawnFn: (() => {
        seenAtSpawn = existsSync(join(dir, SLUG, 'input.json'));
        return child;
      }) as never,
    });
    const p = h({
      job: job({ slug: SLUG, files: FILES }),
      signal: new AbortController().signal,
      progress: () => {},
    });
    child.emit('exit', 0, null);
    await expect(p).resolves.toEqual({ slug: SLUG });
    expect(seenAtSpawn).toBe(true);
  });

  it('does not start az make when the folder is missing and the job has no files', async () => {
    let spawned = false;
    const h = makeVideoHandler({
      root: '/r',
      projectsDir: mkdtempSync(join(tmpdir(), 'az-worker-')),
      spawnFn: (() => {
        spawned = true;
        return fakeChild();
      }) as never,
    });
    const p = h({
      job: job({ slug: SLUG }),
      signal: new AbortController().signal,
      progress: () => {},
    });
    await expect(p).rejects.toMatchObject({ code: 'PROJECT_MISSING' });
    expect(spawned).toBe(false);
  });

  it('rejects with the last stderr line on failure', async () => {
    const child = fakeChild();
    const h = makeVideoHandler({ root: '/r', projectsDir: PDIR, spawnFn: (() => child) as never });
    const p = h({
      job: job({ slug: SLUG }),
      signal: new AbortController().signal,
      progress: () => {},
    });
    child.stderr.emit('data', Buffer.from('starting\nMissing DEEPGRAM_API_KEY\n'));
    child.emit('exit', 1, null);
    await expect(p).rejects.toThrow('code 1): Missing DEEPGRAM_API_KEY');
  });

  it('adds the after-run result (the uploaded video) to the job result', async () => {
    const child = fakeChild();
    const seen: string[] = [];
    const h = makeVideoHandler({
      root: '/r',
      projectsDir: PDIR,
      spawnFn: (() => child) as never,
      afterRun: async (slug) => {
        seen.push(slug);
        return { video: `gs://b/projects/${slug}/output/x.mp4` };
      },
    });
    const p = h({
      job: job({ slug: SLUG }),
      signal: new AbortController().signal,
      progress: () => {},
    });
    child.emit('exit', 0, null);
    await expect(p).resolves.toEqual({
      slug: SLUG,
      video: `gs://b/projects/${SLUG}/output/x.mp4`,
    });
    expect(seen).toEqual([SLUG]);
  });

  it('fails the job when saving the finished video fails', async () => {
    const child = fakeChild();
    const h = makeVideoHandler({
      root: '/r',
      projectsDir: PDIR,
      spawnFn: (() => child) as never,
      afterRun: async () => {
        throw new Error('bucket unreachable');
      },
    });
    const p = h({
      job: job({ slug: SLUG }),
      signal: new AbortController().signal,
      progress: () => {},
    });
    child.emit('exit', 0, null);
    await expect(p).rejects.toThrow('saving it failed: bucket unreachable');
    await expect(p).rejects.toMatchObject({ code: 'UPLOAD_FAILED' });
    await expect(p).rejects.toThrow(`pnpm worker upload ${SLUG}`);
  });

  it('gives up on an upload that passes AUTOZENLY_UPLOAD_TIMEOUT_MS', async () => {
    const child = fakeChild();
    let seenSignal: AbortSignal | undefined;
    const h = makeVideoHandler({
      root: '/r',
      projectsDir: PDIR,
      env: { AUTOZENLY_UPLOAD_TIMEOUT_MS: '30' },
      spawnFn: (() => child) as never,
      afterRun: (_slug, signal) => {
        seenSignal = signal;
        return new Promise(() => {}); // a stuck upload
      },
    });
    const p = h({
      job: job({ slug: SLUG }),
      signal: new AbortController().signal,
      progress: () => {},
    });
    child.emit('exit', 0, null);
    await expect(p).rejects.toThrow(/saving it failed: it took longer than 0 s/);
    await expect(p).rejects.toMatchObject({ code: 'UPLOAD_FAILED' });
    expect(seenSignal?.aborted).toBe(true);
  });

  it('stops the upload when the lease is lost', async () => {
    const child = fakeChild();
    const abort = new AbortController();
    const h = makeVideoHandler({
      root: '/r',
      projectsDir: PDIR,
      spawnFn: (() => child) as never,
      afterRun: () => new Promise(() => {}),
    });
    const p = h({ job: job({ slug: SLUG }), signal: abort.signal, progress: () => {} });
    child.emit('exit', 0, null);
    abort.abort();
    await expect(p).rejects.toThrow(/taken over by another worker/);
  });

  it('does not run the after-run step when az make fails', async () => {
    const child = fakeChild();
    let called = false;
    const h = makeVideoHandler({
      root: '/r',
      projectsDir: PDIR,
      spawnFn: (() => child) as never,
      afterRun: async () => {
        called = true;
        return {};
      },
    });
    const p = h({
      job: job({ slug: SLUG }),
      signal: new AbortController().signal,
      progress: () => {},
    });
    child.emit('exit', 1, null);
    await expect(p).rejects.toThrow('code 1');
    expect(called).toBe(false);
  });

  it('stops the run when the lease is lost', async () => {
    const child = fakeChild();
    const h = makeVideoHandler({ root: '/r', projectsDir: PDIR, spawnFn: (() => child) as never });
    const abort = new AbortController();
    const p = h({ job: job({ slug: SLUG }), signal: abort.signal, progress: () => {} });
    abort.abort();
    await expect(p).rejects.toThrow('SIGTERM');
  });
});

describe('worker limits', () => {
  it('refuses live jobs unless the worker itself is live', () => {
    expect(() => applyWorkerLimits({ slug: SLUG, live: true, maxVoiceChars: 900 }, {})).toThrow(
      /AUTOZENLY_LIVE/,
    );
    expect(applyWorkerLimits({ slug: SLUG, live: false, maxVoiceChars: 900 }, {}).live).toBe(false);
  });
  it("never goes above the worker's own voice cap", () => {
    const env = { AUTOZENLY_LIVE: '1', AUTOZENLY_MAX_VOICE_CHARS: '500' };
    expect(
      applyWorkerLimits({ slug: SLUG, live: true, maxVoiceChars: 99999 }, env).maxVoiceChars,
    ).toBe(500);
    expect(
      applyWorkerLimits({ slug: SLUG, live: true, maxVoiceChars: 300 }, env).maxVoiceChars,
    ).toBe(300);
    expect(
      applyWorkerLimits({ slug: SLUG, live: false, maxVoiceChars: 99999 }, {}).maxVoiceChars,
    ).toBe(1500);
  });
  it('stops a run that passes the time limit', async () => {
    const child = fakeChild();
    const h = makeVideoHandler({
      root: '/r',
      projectsDir: PDIR,
      env: { AUTOZENLY_JOB_TIMEOUT_MS: '20' },
      spawnFn: (() => child) as never,
    });
    const p = h({
      job: job({ slug: SLUG }),
      signal: new AbortController().signal,
      progress: () => {},
    });
    await expect(p).rejects.toThrow(/longer than/);
  });
});
