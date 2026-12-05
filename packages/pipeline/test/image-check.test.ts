import { deflateSync } from 'node:zlib';
import { gradientPng } from '@autozenly/adapters';
import { describe, expect, it } from 'vitest';
import { checkImage } from '../src/image-check';
import { pngFile, tinyJpeg } from './fixtures';

const webp = (kind: string, extra: number[], declared?: number) => {
  const body = [...new TextEncoder().encode(kind), 10, 0, 0, 0, ...extra];
  const size = declared ?? 4 + body.length;
  return new Uint8Array([
    ...new TextEncoder().encode('RIFF'),
    size & 0xff,
    (size >> 8) & 0xff,
    0,
    0,
    ...new TextEncoder().encode('WEBP'),
    ...body,
  ]);
};

describe('checkImage', async () => {
  it('accepts complete PNG, JPEG and WebP files and reads their size', async () => {
    expect(await checkImage(gradientPng(30, 50, [0, 0, 0], [9, 9, 9]))).toEqual({
      ok: true,
      format: 'png',
      width: 30,
      height: 50,
    });
    expect(await checkImage(tinyJpeg())).toEqual({ ok: true, format: 'jpg', width: 2, height: 2 });
    // VP8X: canvas size is stored minus one, 24-bit little endian.
    const vp8x = webp('VP8X', [0, 0, 0, 0, 99, 0, 0, 199, 0, 0]);
    expect(await checkImage(vp8x)).toEqual({ ok: true, format: 'webp', width: 100, height: 200 });
  });

  it('rejects cut-off files that still start with the right bytes', async () => {
    const png = gradientPng(60, 60, [10, 20, 30], [200, 100, 50]);
    expect(await checkImage(png.slice(0, png.length - 12))).toMatchObject({ ok: false });
    expect(await checkImage(png.slice(0, 40))).toMatchObject({ ok: false });
    const jpg = tinyJpeg();
    expect(await checkImage(jpg.slice(0, jpg.length - 2))).toEqual({
      ok: false,
      reason: 'JPEG is cut off (no end marker)',
    });
    expect(await checkImage(jpg.slice(0, 10))).toMatchObject({ ok: false });
    const vp8x = webp('VP8X', [0, 0, 0, 0, 99, 0, 0, 199, 0, 0], 500);
    expect(await checkImage(vp8x)).toEqual({ ok: false, reason: 'WebP is cut off' });
  });

  it('rejects a PNG whose chunk checksum is wrong', async () => {
    const png = gradientPng(8, 8, [0, 0, 0], [255, 255, 255]);
    png[20] = (png[20] ?? 0) ^ 0xff; // inside IHDR
    expect(await checkImage(png)).toMatchObject({
      ok: false,
      reason: expect.stringMatching(/IHDR/),
    });
  });

  it('rejects empty and non-picture files', async () => {
    expect(await checkImage(new Uint8Array())).toEqual({ ok: false, reason: 'the file is empty' });
    expect(await checkImage(new TextEncoder().encode('<html>'))).toMatchObject({ ok: false });
  });

  it('stops inflating a decompression bomb at the size the header promises', async () => {
    // 8×8 grey header, but the pixel data inflates to 64 MB.
    const bomb = pngFile(
      { width: 8, height: 8, bitDepth: 8, colorType: 0 },
      deflateSync(Buffer.alloc(64 << 20)),
    );
    expect(bomb.length).toBeLessThan(200_000);
    const before = process.memoryUsage().rss;
    expect(await checkImage(bomb)).toEqual({
      ok: false,
      reason: 'PNG pixel data is larger than its header says',
    });
    expect(process.memoryUsage().rss - before).toBeLessThan(48 << 20);
  });

  it('rejects PNG pixel data shorter than the header promises', async () => {
    const short = pngFile(
      { width: 8, height: 8, bitDepth: 8, colorType: 0 },
      deflateSync(Buffer.alloc(40)),
    );
    expect(await checkImage(short)).toEqual({ ok: false, reason: 'PNG pixel data is cut off' });
  });

  it('accepts an interlaced PNG with the exact Adam7 data size', async () => {
    // 3×3 grey, 8-bit. Passes 2 and 3 are empty at this size.
    // Pass sizes (rows × (1 + width)): p1 1×2, p4 1×2, p5 1×3, p6 2×2, p7 1×4 = 2+2+3+4+4 = 15.
    const png = pngFile(
      { width: 3, height: 3, bitDepth: 8, colorType: 0, interlace: 1 },
      deflateSync(Buffer.alloc(15)),
    );
    expect(await checkImage(png)).toEqual({ ok: true, format: 'png', width: 3, height: 3 });
  });

  it('refuses pictures over 8192 px on a side before decoding them', async () => {
    const png = pngFile(
      { width: 100_000, height: 100_000, bitDepth: 8, colorType: 6 },
      deflateSync(Buffer.alloc(10)),
    );
    expect(await checkImage(png)).toEqual({
      ok: false,
      reason: 'picture is 100000×100000, larger than 8192 px on a side',
    });
    const jpg = tinyJpeg();
    jpg.set([0xff, 0xff, 0xff, 0xff], 7); // SOF0 height and width = 65535
    expect(await checkImage(jpg)).toMatchObject({
      ok: false,
      reason: expect.stringMatching(/65535×65535/),
    });
    const vp8x = webp('VP8X', [0, 0, 0, 0, 0xff, 0x3f, 0, 0x63, 0, 0]); // 16384 × 100
    expect(await checkImage(vp8x)).toMatchObject({
      ok: false,
      reason: expect.stringMatching(/16384×100/),
    });
  });

  it('rejects an unknown PNG pixel format', async () => {
    const png = pngFile(
      { width: 2, height: 2, bitDepth: 3, colorType: 2 },
      deflateSync(Buffer.alloc(10)),
    );
    expect(await checkImage(png)).toEqual({ ok: false, reason: 'PNG has an unknown pixel format' });
  });
});
