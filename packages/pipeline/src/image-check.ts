import { createInflate } from 'node:zlib';

export type ImageCheck =
  | { ok: true; format: 'png' | 'jpg' | 'webp'; width: number; height: number }
  | { ok: false; reason: string };

const bad = (reason: string): ImageCheck => ({ ok: false, reason });

/** Larger than any background we render (1080×1920); bigger files are refused before decoding. */
export const MAX_SIDE = 8192;

const tooBig = (width: number, height: number) =>
  width > MAX_SIDE || height > MAX_SIDE
    ? bad(`picture is ${width}×${height}, larger than ${MAX_SIDE} px on a side`)
    : null;

const u32 = (b: Uint8Array, i: number) =>
  (((b[i] ?? 0) << 24) | ((b[i + 1] ?? 0) << 16) | ((b[i + 2] ?? 0) << 8) | (b[i + 3] ?? 0)) >>> 0;
const u16 = (b: Uint8Array, i: number) => ((b[i] ?? 0) << 8) | (b[i + 1] ?? 0);
const u16le = (b: Uint8Array, i: number) => (b[i] ?? 0) | ((b[i + 1] ?? 0) << 8);
const u24le = (b: Uint8Array, i: number) =>
  (b[i] ?? 0) | ((b[i + 1] ?? 0) << 8) | ((b[i + 2] ?? 0) << 16);
const ascii = (b: Uint8Array, from: number, to: number) =>
  String.fromCharCode(...b.subarray(from, to));

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(b: Uint8Array): number {
  let c = 0xffffffff;
  for (const x of b) c = (CRC_TABLE[(c ^ x) & 0xff] as number) ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** Channels per pixel for each PNG colour type, and the bit depths it allows. */
const PNG_FORMATS: Record<number, { channels: number; depths: number[] }> = {
  0: { channels: 1, depths: [1, 2, 4, 8, 16] },
  2: { channels: 3, depths: [8, 16] },
  3: { channels: 1, depths: [1, 2, 4, 8] },
  4: { channels: 2, depths: [8, 16] },
  6: { channels: 4, depths: [8, 16] },
};

/** Adam7 passes: x start, y start, x step, y step. */
const ADAM7 = [
  [0, 0, 8, 8],
  [4, 0, 8, 8],
  [0, 4, 4, 8],
  [2, 0, 4, 4],
  [0, 2, 2, 4],
  [1, 0, 2, 2],
  [0, 1, 1, 2],
] as const;

/** The exact size of a PNG's decompressed pixel data: each row is one filter byte plus pixels. */
function pngRawSize(width: number, height: number, bitsPerPixel: number, interlaced: boolean) {
  const rows = (w: number, h: number) =>
    w > 0 && h > 0 ? h * (1 + Math.ceil((w * bitsPerPixel) / 8)) : 0;
  if (!interlaced) return rows(width, height);
  let total = 0;
  for (const [x0, y0, dx, dy] of ADAM7) {
    total += rows(Math.ceil((width - x0) / dx), Math.ceil((height - y0) / dy));
  }
  return total;
}

/**
 * Inflates `data` and counts the output without keeping it, so memory stays flat. Stops as soon as
 * the output passes `cap` (a decompression bomb). Resolves to the size, 'over', or 'damaged'.
 */
function inflatedSize(data: Uint8Array, cap: number): Promise<number | 'over' | 'damaged'> {
  return new Promise((resolve) => {
    const z = createInflate();
    let size = 0;
    let settled = false;
    const finish = (v: number | 'over' | 'damaged') => {
      if (settled) return;
      settled = true;
      resolve(v);
    };
    z.on('data', (chunk: Buffer) => {
      size += chunk.length;
      if (size > cap) {
        finish('over');
        z.destroy();
      }
    });
    z.on('error', () => finish('damaged'));
    z.on('end', () => finish(size));
    z.end(data);
  });
}

/**
 * Every chunk present with a matching CRC, ending in IEND, and the pixel data inflates to exactly
 * the size the header promises (checked without holding the decoded pixels in memory).
 */
async function checkPng(b: Uint8Array): Promise<ImageCheck> {
  let i = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = -1;
  let interlaced = false;
  const idat: Uint8Array[] = [];
  let ended = false;
  while (i + 12 <= b.length) {
    const len = u32(b, i);
    const type = ascii(b, i + 4, i + 8);
    const end = i + 12 + len;
    if (end > b.length) return bad(`PNG is cut off inside the ${type} chunk`);
    if (crc32(b.subarray(i + 4, i + 8 + len)) !== u32(b, i + 8 + len)) {
      return bad(`PNG ${type} chunk is damaged (checksum mismatch)`);
    }
    if (type === 'IHDR') {
      if (len !== 13) return bad('PNG image header is damaged');
      width = u32(b, i + 8);
      height = u32(b, i + 12);
      bitDepth = b[i + 16] ?? 0;
      colorType = b[i + 17] ?? -1;
      interlaced = b[i + 20] === 1;
    } else if (type === 'IDAT') {
      idat.push(b.subarray(i + 8, i + 8 + len));
    } else if (type === 'IEND') {
      ended = true;
      break;
    }
    i = end;
  }
  if (!ended) return bad('PNG is cut off (no end marker)');
  if (!width || !height) return bad('PNG has no image header');
  const huge = tooBig(width, height);
  if (huge) return huge;
  const fmt = PNG_FORMATS[colorType];
  const channels = fmt?.depths.includes(bitDepth) ? fmt.channels : 0;
  if (!channels) return bad('PNG has an unknown pixel format');
  if (!idat.length) return bad('PNG has no pixel data');
  const expected = pngRawSize(width, height, channels * bitDepth, interlaced);
  const size = await inflatedSize(Buffer.concat(idat), expected);
  if (size === 'over') return bad('PNG pixel data is larger than its header says');
  if (size === 'damaged') return bad('PNG pixel data is damaged');
  if (size < expected) return bad('PNG pixel data is cut off');
  return { ok: true, format: 'png', width, height };
}

/** Segments walk cleanly to the scan data, which is followed by an end-of-image marker. */
function checkJpeg(b: Uint8Array): ImageCheck {
  let i = 2;
  let width = 0;
  let height = 0;
  let sawScan = false;
  while (i + 4 <= b.length) {
    if (b[i] !== 0xff) return bad('JPEG structure is damaged');
    const marker = b[i + 1] ?? 0;
    if (marker === 0xff) {
      i++; // fill byte
      continue;
    }
    if (marker === 0xd9) break;
    if (marker >= 0xd0 && marker <= 0xd7) {
      i += 2;
      continue;
    }
    const len = u16(b, i + 2);
    if (len < 2 || i + 2 + len > b.length) return bad('JPEG is cut off inside a header');
    // SOF0–SOF15 (except DHT, JPG and DAC) carry the size.
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
      height = u16(b, i + 5);
      width = u16(b, i + 7);
    }
    if (marker === 0xda) {
      sawScan = true;
      break;
    }
    i += 2 + len;
  }
  if (!width || !height) return bad('JPEG has no image size');
  if (!sawScan) return bad('JPEG has no image data');
  const huge = tooBig(width, height);
  if (huge) return huge;
  // After the scan, the file must end with FFD9 (allowing a little trailing padding).
  let end = b.length;
  while (end > 2 && b.length - end < 64 && (b[end - 1] === 0x00 || b[end - 1] === 0x0a)) end--;
  if (b[end - 2] !== 0xff || b[end - 1] !== 0xd9) return bad('JPEG is cut off (no end marker)');
  return { ok: true, format: 'jpg', width, height };
}

/** The RIFF length matches the file, and the first chunk is a known WebP image chunk. */
function checkWebp(b: Uint8Array): ImageCheck {
  const riff = u32le(b, 4) + 8;
  if (riff > b.length) return bad('WebP is cut off');
  const kind = ascii(b, 12, 16);
  let width = 0;
  let height = 0;
  if (kind === 'VP8X' && b.length >= 30) {
    width = u24le(b, 24) + 1;
    height = u24le(b, 27) + 1;
  } else if (kind === 'VP8 ' && b.length >= 30) {
    width = u16le(b, 26) & 0x3fff;
    height = u16le(b, 28) & 0x3fff;
  } else if (kind === 'VP8L' && b.length >= 25) {
    const bits = u32le(b, 21);
    width = (bits & 0x3fff) + 1;
    height = ((bits >>> 14) & 0x3fff) + 1;
  } else {
    return bad('WebP has no image data');
  }
  if (!width || !height) return bad('WebP has no image size');
  const huge = tooBig(width, height);
  if (huge) return huge;
  return { ok: true, format: 'webp', width, height };
}

function u32le(b: Uint8Array, i: number): number {
  return (
    ((b[i] ?? 0) | ((b[i + 1] ?? 0) << 8) | ((b[i + 2] ?? 0) << 16) | ((b[i + 3] ?? 0) << 24)) >>> 0
  );
}

/**
 * Checks that bytes are a complete PNG, JPEG or WebP picture, not just the right first bytes:
 * a cut-off download would otherwise render as a partial strip over a blank background. Pictures
 * larger than MAX_SIDE on a side are refused, and PNG pixel data is never decoded past the size
 * its header promises, so a small hostile file can't exhaust memory.
 */
export async function checkImage(b: Uint8Array): Promise<ImageCheck> {
  if (b.length === 0) return bad('the file is empty');
  if (b.length >= 8 && u32(b, 0) === 0x89504e47 && u32(b, 4) === 0x0d0a1a0a) return checkPng(b);
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return checkJpeg(b);
  if (b.length >= 16 && ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 12) === 'WEBP')
    return checkWebp(b);
  return bad('not a PNG, JPEG or WebP picture');
}
