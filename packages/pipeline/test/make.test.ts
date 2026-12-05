import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { FakeLLM, FakeTranscriber, FakeTTS, LocalStorage } from '@autozenly/adapters';
import type { Context, Renderer } from '@autozenly/core';
import { afterEach, describe, expect, it } from 'vitest';
import { make } from '../src/make';
import { DEFAULT_SETTINGS } from '../src/project';

const silent = { info() {}, warn() {}, error() {} };

function setup() {
  const dir = mkdtempSync(join(tmpdir(), 'az-make-'));
  writeFileSync(
    join(dir, 'input.json'),
    JSON.stringify({
      mode: 'topic',
      topic: 'Why is the sky blue?',
      settings: { ...DEFAULT_SETTINGS, lengthSec: 30 },
      createdAt: '2026-11-19T00:00:00Z',
    }),
  );
  let renders = 0;
  let ttsCalls = 0;
  const tts = new FakeTTS();
  const storage = new LocalStorage(dir);
  const renderer: Renderer & { cacheKey: string; thumbFails: boolean } = {
    cacheKey: 'r1',
    thumbFails: false,
    async render(_input, out) {
      renders++;
      await storage.put(out.videoKey, new Uint8Array([1]), 'video/mp4');
      if (this.thumbFails) return { videoKey: out.videoKey, bytes: 1, durationSec: 1 };
      await storage.put(out.thumbKey, new Uint8Array([1]), 'image/jpeg');
      return { ...out, bytes: 1, durationSec: 1 };
    },
  };
  const ctx: Context = {
    llm: new FakeLLM(),
    tts: {
      synthesize: (...a) => {
        ttsCalls++;
        return tts.synthesize(...a);
      },
    },
    stt: new FakeTranscriber(),
    storage,
    renderer,
    repo: { projects: null, jobs: null, assets: null },
    log: silent,
    clock: { now: () => new Date() },
  };
  return { dir, ctx, storage, renderer, counts: () => ({ renders, ttsCalls }) };
}

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

describe('make', () => {
  it('runs every step, then skips everything when nothing changed', async () => {
    const { dir, ctx, counts } = setup();
    dirs.push(dir);
    const first = await make(ctx, { slug: 'sky' });
    expect(first.video).toBe('output/sky-v1.mp4');
    expect(counts()).toEqual({ renders: 1, ttsCalls: 6 });

    await make(ctx, { slug: 'sky' });
    expect(counts()).toEqual({ renders: 1, ttsCalls: 6 });
  });

  it('re-voices only the scene whose narration changed, and versions the render', async () => {
    const { dir, ctx, storage, counts } = setup();
    dirs.push(dir);
    await make(ctx, { slug: 'sky' });
    const sb = JSON.parse(
      new TextDecoder().decode((await storage.get('storyboard.json')) as Uint8Array),
    );
    sb.scenes[1].narration = 'A different sentence for the second scene.';
    await storage.put(
      'storyboard.json',
      new TextEncoder().encode(JSON.stringify(sb)),
      'application/json',
    );

    const res = await make(ctx, { slug: 'sky' });
    expect(counts()).toEqual({ renders: 2, ttsCalls: 7 });
    expect(res.video).toBe('output/sky-v2.mp4');
  });

  it('regenerates a cached audio file that was deleted by hand', async () => {
    const { dir, ctx, storage, counts } = setup();
    dirs.push(dir);
    const first = await make(ctx, { slug: 'sky' });
    const audioKey = first.state.steps.voice?.outputs?.[0] as string;
    await storage.delete(audioKey);
    await storage.delete(audioKey.replace(/\.wav$/, '.json'));
    await make(ctx, { slug: 'sky', until: 'voice' });
    expect(counts().ttsCalls).toBe(7);
  });

  it('stops after the requested step', async () => {
    const { dir, ctx, counts } = setup();
    dirs.push(dir);
    const res = await make(ctx, { slug: 'sky', until: 'plan' });
    expect(res.state.steps.plan?.status).toBe('done');
    expect(res.state.steps.voice?.status).toBe('pending');
    expect(counts().ttsCalls).toBe(0);
  });

  it('does not cache estimated timing when transcription fails, and warns', async () => {
    const { dir, ctx, storage } = setup();
    dirs.push(dir);
    const res = await make(ctx, { slug: 'sky', until: 'timing' });
    const warnings = res.state.steps.timing?.warnings ?? [];
    expect(warnings.join(' ')).toMatch(/transcription failed for s1/);
    const cached = await Promise.all(
      ['s1', 's2'].map(async (id) =>
        (await readdir(join(dir, 'timing')).catch(() => [])).some((f) => f.startsWith(id)),
      ),
    );
    expect(cached).toEqual([false, false]);
    void storage;
  });

  it('re-renders when the renderer code changes', async () => {
    const { dir, ctx, renderer, counts } = setup();
    dirs.push(dir);
    await make(ctx, { slug: 'sky' });
    renderer.cacheKey = 'r2';
    const res = await make(ctx, { slug: 'sky' });
    expect(counts().renders).toBe(2);
    expect(res.video).toBe('output/sky-v2.mp4');
  });

  it('records the version when only the thumbnail fails', async () => {
    const { dir, ctx, renderer } = setup();
    dirs.push(dir);
    renderer.thumbFails = true;
    const res = await make(ctx, { slug: 'sky' });
    expect(res.state.renders).toHaveLength(1);
    expect(res.state.steps.render?.warnings?.[0]).toMatch(/thumbnail/);
  });

  it('warns instead of silently re-hashing when input.json changes after planning', async () => {
    const { dir, ctx, storage } = setup();
    dirs.push(dir);
    const first = await make(ctx, { slug: 'sky', until: 'plan' });
    const input = JSON.parse(
      new TextDecoder().decode((await storage.get('input.json')) as Uint8Array),
    );
    input.settings.lengthSec = 60;
    await storage.put(
      'input.json',
      new TextEncoder().encode(JSON.stringify(input)),
      'application/json',
    );
    const res = await make(ctx, { slug: 'sky', until: 'plan' });
    expect(res.state.steps.plan?.inputHash).toBe(first.state.steps.plan?.inputHash);
    expect(res.state.steps.plan?.warnings?.[0]).toMatch(/plan --force/);
  });
});
