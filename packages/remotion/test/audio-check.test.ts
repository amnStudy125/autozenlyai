import { randomBytes } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { RenderInternals } from '@remotion/renderer';
import { afterAll, describe, expect, it } from 'vitest';
import { firstError, LocalRenderer } from '../src/render';

const dir = mkdtempSync(join(tmpdir(), 'az-audio-check-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

/** One second of a 440 Hz tone as 16-bit mono WAV. */
function toneWav(): Buffer {
  const rate = 8000;
  const data = Buffer.alloc(rate * 2);
  for (let i = 0; i < rate; i++)
    data.writeInt16LE(Math.round(8000 * Math.sin((i / rate) * 2 * Math.PI * 440)), i * 2);
  const h = Buffer.alloc(44);
  h.write('RIFF', 0, 'ascii');
  h.writeUInt32LE(36 + data.length, 4);
  h.write('WAVEfmt ', 8, 'ascii');
  h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20);
  h.writeUInt16LE(1, 22);
  h.writeUInt32LE(rate, 24);
  h.writeUInt32LE(rate * 2, 28);
  h.writeUInt16LE(2, 32);
  h.writeUInt16LE(16, 34);
  h.write('data', 36, 'ascii');
  h.writeUInt32LE(data.length, 40);
  return Buffer.concat([h, data]);
}

describe('LocalRenderer.checkAudio', () => {
  const renderer = new LocalRenderer({ projectRoot: dir });

  it('accepts a file that decodes', async () => {
    writeFileSync(join(dir, 'good.wav'), toneWav());
    expect(await renderer.checkAudio('good.wav')).toEqual({ ok: true });
  });

  it('rejects an MP3 header followed by junk', async () => {
    writeFileSync(
      join(dir, 'bad.mp3'),
      Buffer.concat([Buffer.from([0xff, 0xfb, 0x90, 0x64]), randomBytes(20_000)]),
    );
    const r = await renderer.checkAudio('bad.mp3');
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toMatch(/invalid data|mpeg|header/i);
  });

  it('accepts a real MP3 with zero padding at the end, which renders fine', async () => {
    writeFileSync(join(dir, 'tone.wav'), toneWav());
    const enc = await RenderInternals.callFf({
      bin: 'ffmpeg',
      args: [
        '-v',
        'error',
        '-y',
        '-i',
        join(dir, 'tone.wav'),
        '-c:a',
        'libmp3lame',
        join(dir, 'tone.mp3'),
      ],
      indent: false,
      logLevel: 'error',
      binariesDirectory: null,
      cancelSignal: undefined,
      options: { reject: false },
    });
    expect(enc.exitCode).toBe(0);
    writeFileSync(
      join(dir, 'padded.mp3'),
      Buffer.concat([readFileSync(join(dir, 'tone.mp3')), Buffer.alloc(4096)]),
    );
    expect(await renderer.checkAudio('padded.mp3')).toEqual({ ok: true });
  });

  it('rejects an ID3 tag followed by junk', async () => {
    writeFileSync(
      join(dir, 'junk.mp3'),
      Buffer.concat([Buffer.from('ID3'), Buffer.alloc(7), randomBytes(4096)]),
    );
    expect((await renderer.checkAudio('junk.mp3')).ok).toBe(false);
  });

  it('rejects a missing file instead of throwing', async () => {
    const r = await renderer.checkAudio('nope.mp3');
    expect(r.ok).toBe(false);
  });
});

describe('firstError', () => {
  it('drops ffmpeg prefixes and prefers the invalid-data line', () => {
    const stderr =
      '[mp3 @ 0x55] Header missing\n[aist#0:0/mp3 @ 0x1] [dec:mp3 @ 0x2] Error submitting packet to decoder: Invalid data found when processing input\n';
    expect(firstError(stderr)).toBe(
      'Error submitting packet to decoder: Invalid data found when processing input',
    );
    expect(firstError('')).toBe('unknown error');
    expect(firstError('x'.repeat(300))).toHaveLength(120);
  });
});
