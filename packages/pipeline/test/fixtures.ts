import { crc32 } from 'node:zlib';

/** A structurally complete 2×2 JPEG header + scan + end marker (enough for the file check). */
export function tinyJpeg(): Uint8Array {
  return new Uint8Array([
    0xff,
    0xd8, // SOI
    0xff,
    0xc0,
    0x00,
    0x0b,
    0x08,
    0x00,
    0x02,
    0x00,
    0x02,
    0x01,
    0x01,
    0x11,
    0x00, // SOF0 2×2
    0xff,
    0xda,
    0x00,
    0x08,
    0x01,
    0x01,
    0x00,
    0x00,
    0x3f,
    0x00, // SOS
    0x12,
    0x34,
    0x56, // scan data
    0xff,
    0xd9, // EOI
  ]);
}

/** A PNG with the given header fields and raw IDAT bytes (already compressed or not). */
export function pngFile(
  h: { width: number; height: number; bitDepth: number; colorType: number; interlace?: number },
  idat: Uint8Array,
): Uint8Array {
  const chunk = (type: string, data: Uint8Array) => {
    const out = Buffer.alloc(12 + data.length);
    out.writeUInt32BE(data.length, 0);
    out.write(type, 4, 'ascii');
    out.set(data, 8);
    out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
    return out;
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(h.width, 0);
  ihdr.writeUInt32BE(h.height, 4);
  ihdr[8] = h.bitDepth;
  ihdr[9] = h.colorType;
  ihdr[12] = h.interlace ?? 0;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', idat),
    chunk('IEND', new Uint8Array()),
  ]);
}
