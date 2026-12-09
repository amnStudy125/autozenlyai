import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { EstimateTranscriber, KokoroTTS } from '../src/kokoro';

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

/** A stand-in voice server in Node that speaks the same line protocol as kokoro_server.py. */
function fakeServer(body = ''): string {
  const dir = mkdtempSync(join(tmpdir(), 'az-kokoro-'));
  dirs.push(dir);
  const file = join(dir, 'server.mjs');
  writeFileSync(
    file,
    `import { writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
${body}
console.log(JSON.stringify({ ready: true }));
createInterface({ input: process.stdin }).on('line', (line) => {
  const req = JSON.parse(line);
  if (req.text === 'fail') return console.log(JSON.stringify({ id: req.id, ok: false, error: 'bad text' }));
  writeFileSync(req.out, JSON.stringify(req));
  console.log(JSON.stringify({ id: req.id, ok: true, samples: 36000, rate: 24000 }));
});
`,
  );
  return file;
}

const opts = { model: 'm', speed: 1 };

describe('KokoroTTS', () => {
  it('fails clearly, without retrying, when Kokoro is not set up', async () => {
    await expect(new KokoroTTS({}).synthesize('hi', { id: 'x' }, opts)).rejects.toMatchObject({
      code: 'KOKORO_NOT_SET_UP',
      retryable: false,
    });
    await expect(
      new KokoroTTS({ python: '/nowhere/python' }).synthesize('hi', { id: 'x' }, opts),
    ).rejects.toThrow(/no Python at \/nowhere\/python/);
  });

  it('sends each line to one server process and picks the voice by language', async () => {
    const tts = new KokoroTTS({ python: process.execPath, script: fakeServer() });
    try {
      const [a, b] = await Promise.all([
        tts.synthesize('Namaste', { id: 'brian' }, { ...opts, language: 'hinglish' }),
        tts.synthesize('Hello', { id: 'brian' }, { ...opts, language: 'en', speed: 1.1 }),
      ]);
      expect(a.format).toBe('wav');
      expect(a.durationMs).toBe(1500);
      const sentA = JSON.parse(new TextDecoder().decode(a.audio));
      const sentB = JSON.parse(new TextDecoder().decode(b.audio));
      expect(sentA).toMatchObject({ text: 'Namaste', lang: 'h', voice: 'hf_alpha' });
      expect(sentB).toMatchObject({ text: 'Hello', lang: 'a', voice: 'af_heart', speed: 1.1 });
      await expect(tts.synthesize('fail', { id: 'x' }, opts)).rejects.toMatchObject({
        code: 'KOKORO_FAILED',
      });
    } finally {
      tts.stop();
    }
  });

  it('reports a server that cannot start', async () => {
    const tts = new KokoroTTS({ python: process.execPath, script: fakeServer('process.exit(3);') });
    await expect(tts.synthesize('hi', { id: 'x' }, opts)).rejects.toMatchObject({
      code: 'KOKORO_NOT_SET_UP',
    });
  });
});

describe('EstimateTranscriber', () => {
  it('marks "no transcriber" so the timing step estimates from the text', async () => {
    const t = new EstimateTranscriber();
    expect(t.modelId).toBe('estimate');
    await expect(t.wordTimestamps()).rejects.toThrow(/estimated/);
  });
});
