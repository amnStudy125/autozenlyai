import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { FakeImageGen, FakeLLM, FakeTranscriber, FakeTTS, LocalStorage } from '@autozenly/adapters';
import type { Context, ImageGen, Renderer, RenderInput, Settings } from '@autozenly/core';
import { afterEach, describe, expect, it } from 'vitest';
import { make } from '../src/make';
import { DEFAULT_SETTINGS, ProjectState } from '../src/project';
import { tinyJpeg } from './fixtures';

const silent = { info() {}, warn() {}, error() {} };
const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

function setup(images?: ImageGen, extra: Partial<Settings> = {}, stock?: ImageGen) {
  const dir = mkdtempSync(join(tmpdir(), 'az-img-'));
  dirs.push(dir);
  writeFileSync(
    join(dir, 'input.json'),
    JSON.stringify({
      mode: 'topic',
      topic: 'Why is the sky blue?',
      settings: { ...DEFAULT_SETTINGS, lengthSec: 30, ...extra },
      createdAt: '2026-11-20T00:00:00Z',
    }),
  );
  const storage = new LocalStorage(dir);
  const inputs: RenderInput[] = [];
  const renderer: Renderer = {
    cacheKey: 'r1',
    async render(input, out) {
      inputs.push(input);
      await storage.put(out.videoKey, new Uint8Array([1]), 'video/mp4');
      return { videoKey: out.videoKey, bytes: 1, durationSec: 1 };
    },
  };
  const ctx: Context = {
    llm: new FakeLLM(),
    tts: new FakeTTS(),
    stt: new FakeTranscriber(),
    ...(images ? { images } : {}),
    ...(stock ? { stock } : {}),
    storage,
    renderer,
    repo: { projects: null, jobs: null, assets: null },
    log: silent,
    clock: { now: () => new Date() },
  };
  return { dir, ctx, inputs };
}

function counting(fail: (prompt: string) => boolean = () => false) {
  const fake = new FakeImageGen();
  let calls = 0;
  const gen: ImageGen = {
    modelId: 'test-images',
    async generate(prompt) {
      calls++;
      if (fail(prompt)) throw new Error('provider down');
      return fake.generate(prompt);
    },
  };
  return { gen, calls: () => calls };
}

function stockSource(calls: string[]): ImageGen {
  const fake = new FakeImageGen();
  return {
    modelId: 'test-stock',
    kind: 'stock',
    async generate(query) {
      calls.push(query);
      const img = await fake.generate(query);
      return {
        ...img,
        credit: { source: 'Pexels', photographer: 'Ana B', url: 'https://example.test/p/1' },
      };
    },
  };
}

describe('images step', () => {
  it('Documentary takes stock photos (not AI pictures), searches by keywords and keeps credits', async () => {
    const ai = counting();
    const queries: string[] = [];
    const { dir, ctx, inputs } = setup(ai.gen, { templateId: 'documentary' }, stockSource(queries));
    await make(ctx, { slug: 'sky' });
    expect(ai.calls()).toBe(0);
    expect(queries.length).toBe(6);
    // Short keywords, not the long AI prompt with its style text.
    for (const q of queries) {
      expect(q.split(' ').length).toBeLessThanOrEqual(4);
      expect(q).not.toMatch(/9:16|watermark/i);
    }
    expect(inputs[0]?.scenes[0]?.imageCredit).toBe('Photo: Ana B / Pexels');
    const credits = JSON.parse(readFileSync(join(dir, 'photo-credits.json'), 'utf8'));
    expect(credits).toHaveLength(6);
    expect(credits[0]).toMatchObject({ sceneId: 's1', photographer: 'Ana B' });
    // Cached in the project: a second run searches nothing.
    await make(ctx, { slug: 'sky' });
    expect(queries.length).toBe(6);
  });

  it('Documentary without a stock source makes no pictures and says it draws placeholders', async () => {
    const ai = counting();
    const { ctx, inputs } = setup(ai.gen, { templateId: 'documentary' });
    const lines: string[] = [];
    await make(ctx, { slug: 'sky', onProgress: (_s, m) => lines.push(m) });
    expect(ai.calls()).toBe(0);
    expect(inputs[0]?.scenes.every((s) => !s.imageKey)).toBe(true);
    expect(lines.some((l) => l.includes('placeholder cards'))).toBe(true);
    // One clear line, not a second one about plain backgrounds.
    expect(lines.filter((l) => l.includes('placeholder cards'))).toHaveLength(1);
    expect(lines.some((l) => l.includes('plain backgrounds'))).toBe(false);
  });

  it('makes no pictures for Flat Cartoon, which draws its own backgrounds', async () => {
    const { gen, calls } = counting();
    const { ctx, inputs } = setup(gen, { templateId: 'flat-cartoon' });
    const lines: string[] = [];
    await make(ctx, { slug: 'sky', onProgress: (_s, m) => lines.push(m) });
    expect(calls()).toBe(0);
    expect(inputs[0]?.scenes.every((s) => !s.imageKey)).toBe(true);
    expect(lines.some((l) => l.includes('draws its own backgrounds'))).toBe(true);
  });

  it('makes no pictures when "Let AI choose" picks Flat Cartoon', async () => {
    const { gen, calls } = counting();
    const { ctx, inputs } = setup(gen, { styleAuto: true });
    // The offline planner names no style, so the keyword fallback decides: "sky" → Flat Cartoon.
    await make(ctx, { slug: 'sky' });
    expect(inputs[0]?.templateId).toBe('flat-cartoon');
    expect(calls()).toBe(0);
  });

  it('gives every scene a picture, then reuses them on the next run', async () => {
    const { gen, calls } = counting();
    const { ctx, inputs } = setup(gen);
    await make(ctx, { slug: 'sky' });
    expect(calls()).toBe(6);
    const keys = inputs[0]?.scenes.map((s) => s.imageKey);
    expect(keys?.every((k) => k?.startsWith('images/') && k.endsWith('.png'))).toBe(true);
    await make(ctx, { slug: 'sky' });
    expect(calls()).toBe(6);
    expect(inputs).toHaveLength(1); // nothing changed, so no re-render
  });

  it('keeps going when a picture fails, warns, and retries it next run', async () => {
    let down = true;
    const { gen, calls } = counting((p) => down && p.includes('offline sample'));
    const { dir, ctx, inputs } = setup(gen);
    const res = await make(ctx, { slug: 'sky' });
    expect(res.video).toBe('output/sky-v1.mp4');
    const scenes = inputs[0]?.scenes ?? [];
    expect(scenes.find((s) => s.id === 's2')?.imageKey).toBeUndefined();
    expect(scenes.filter((s) => s.imageKey)).toHaveLength(5);
    const state = ProjectState.parse(JSON.parse(readFileSync(join(dir, 'state.json'), 'utf8')));
    expect(state.steps.images?.warnings?.[0]).toMatch(/no picture for s2/);
    expect(state.usage.images).toBe(5);

    down = false;
    const before = calls();
    await make(ctx, { slug: 'sky' });
    expect(calls() - before).toBe(1);
    expect(inputs.at(-1)?.scenes.every((s) => s.imageKey)).toBe(true);
  });

  it('uses plain backgrounds when there is no image source', async () => {
    const { ctx, inputs } = setup();
    await make(ctx, { slug: 'sky' });
    expect(inputs[0]?.scenes.some((s) => s.imageKey)).toBe(false);
  });

  it('prefers pictures/<scene>.png and re-renders when the file changes', async () => {
    const { gen, calls } = counting();
    const { dir, ctx, inputs } = setup(gen);
    mkdirSync(join(dir, 'pictures'));
    const pic = (await new FakeImageGen().generate('a')).image;
    writeFileSync(join(dir, 'pictures', 's1.png'), pic);
    await make(ctx, { slug: 'sky' });
    expect(calls()).toBe(5);
    const first = inputs[0]?.scenes[0]?.imageKey;
    expect(first).toMatch(/^images\/s1-file-[0-9a-f]{16}\.png$/);

    writeFileSync(join(dir, 'pictures', 's1.png'), (await new FakeImageGen().generate('b')).image);
    await make(ctx, { slug: 'sky' });
    expect(inputs).toHaveLength(2);
    expect(inputs[1]?.scenes[0]?.imageKey).not.toBe(first);
  });

  it('works with only a pictures/ folder and no image source', async () => {
    const { dir, ctx, inputs } = setup();
    mkdirSync(join(dir, 'pictures'));
    writeFileSync(join(dir, 'pictures', 's3.jpeg'), tinyJpeg());
    await make(ctx, { slug: 'sky' });
    const keys = inputs[0]?.scenes.map((s) => s.imageKey);
    expect(keys?.filter(Boolean)).toHaveLength(1);
    expect(keys?.[2]).toMatch(/^images\/s3-file-.*\.jpg$/);
  });

  it('skips a pictures/ file that is not really a picture, with a warning', async () => {
    const { gen, calls } = counting();
    const { dir, ctx, inputs } = setup(gen);
    mkdirSync(join(dir, 'pictures'));
    writeFileSync(join(dir, 'pictures', 's2.png'), 'not a picture');
    await make(ctx, { slug: 'sky' });
    expect(calls()).toBe(6); // s2 fell through to the image source
    expect(inputs[0]?.scenes[1]?.imageKey).toMatch(/^images\/s2-[0-9a-f]{16}\.png$/);
    const state = ProjectState.parse(JSON.parse(readFileSync(join(dir, 'state.json'), 'utf8')));
    expect(state.steps.images?.warnings?.[0]).toMatch(/pictures\/s2\.png \(not a PNG/);
  });

  it('drops a generated file that is not a picture instead of breaking the render', async () => {
    const gen: ImageGen = {
      modelId: 'broken',
      async generate() {
        return { image: new TextEncoder().encode('<html>error</html>'), format: 'png' };
      },
    };
    const { dir, ctx, inputs } = setup(gen);
    const res = await make(ctx, { slug: 'sky' });
    expect(res.video).toBe('output/sky-v1.mp4');
    expect(inputs[0]?.scenes.some((s) => s.imageKey)).toBe(false);
    const state = ProjectState.parse(JSON.parse(readFileSync(join(dir, 'state.json'), 'utf8')));
    expect(state.steps.images?.warnings?.[0]).toMatch(/no picture for s1, s2/);
  });

  it('loads a state.json written before the images step existed', () => {
    const old = {
      slug: 'sky',
      steps: { plan: { status: 'done' }, voice: { status: 'done' } },
      usage: { llmCalls: 1, ttsChars: 10, sttSec: 1 },
      renders: [],
    };
    const s = ProjectState.parse(old);
    expect(s.usage.images).toBe(0);
    expect(s.steps.images).toBeUndefined();
  });
});

describe('images step with broken files', () => {
  it('skips cut-off and empty pictures/ files with a warning', async () => {
    const { dir, ctx, inputs } = setup();
    mkdirSync(join(dir, 'pictures'));
    const png = (await new FakeImageGen().generate('x')).image;
    writeFileSync(join(dir, 'pictures', 's1.png'), png.slice(0, png.length - 20));
    writeFileSync(join(dir, 'pictures', 's2.png'), new Uint8Array());
    const jpg = tinyJpeg();
    writeFileSync(join(dir, 'pictures', 's3.jpg'), jpg.slice(0, jpg.length - 2));
    await make(ctx, { slug: 'sky' });
    expect(inputs[0]?.scenes.some((s) => s.imageKey)).toBe(false);
    const state = ProjectState.parse(JSON.parse(readFileSync(join(dir, 'state.json'), 'utf8')));
    const w = state.steps.images?.warnings?.[0] ?? '';
    expect(w).toMatch(/pictures\/s1\.png \(PNG is cut off/);
    expect(w).toMatch(/pictures\/s2\.png \(the file is empty\)/);
    expect(w).toMatch(/pictures\/s3\.jpg \(JPEG is cut off/);
  });
});
