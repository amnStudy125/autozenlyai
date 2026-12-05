import { EventEmitter } from 'node:events';
import { ObjectId } from 'mongodb';
import { describe, expect, it } from 'vitest';
import { applyWorkerLimits, makeCommand, makeVideoHandler, parsePayload } from '../src/make-video';

const SLUG = 'web-abc123-0a1b2c';

describe('parsePayload', () => {
  it('accepts a valid slug and fills defaults', () => {
    expect(parsePayload({ slug: SLUG })).toEqual({ slug: SLUG, live: false, maxVoiceChars: 1500 });
  });
  it('rejects a missing or unsafe slug', () => {
    expect(() => parsePayload({})).toThrow(/slug/);
    expect(() => parsePayload({ slug: '../etc' })).toThrow(/slug/);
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
    const h = makeVideoHandler({ root: '/r', projectsDir: '/p', spawnFn: (() => child) as never });
    const p = h({
      job: job({ slug: SLUG }),
      signal: new AbortController().signal,
      progress: () => {},
    });
    child.emit('exit', 0, null);
    await expect(p).resolves.toEqual({ slug: SLUG });
  });

  it('rejects with the last stderr line on failure', async () => {
    const child = fakeChild();
    const h = makeVideoHandler({ root: '/r', projectsDir: '/p', spawnFn: (() => child) as never });
    const p = h({
      job: job({ slug: SLUG }),
      signal: new AbortController().signal,
      progress: () => {},
    });
    child.stderr.emit('data', Buffer.from('starting\nMissing DEEPGRAM_API_KEY\n'));
    child.emit('exit', 1, null);
    await expect(p).rejects.toThrow('code 1): Missing DEEPGRAM_API_KEY');
  });

  it('stops the run when the lease is lost', async () => {
    const child = fakeChild();
    const h = makeVideoHandler({ root: '/r', projectsDir: '/p', spawnFn: (() => child) as never });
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
      projectsDir: '/p',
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
