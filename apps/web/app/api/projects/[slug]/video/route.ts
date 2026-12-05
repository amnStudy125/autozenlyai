import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { Readable } from 'node:stream';
import { isSlug, videoPath } from '../../../../../lib/jobs';

/** The finished MP4 for a project, streamed from disk. */
export async function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const path = isSlug(slug) ? videoPath(slug) : null;
  if (!path) {
    return Response.json(
      { error: { code: 'NOT_FOUND', message: 'No video yet.' } },
      { status: 404 },
    );
  }
  const info = await stat(/* turbopackIgnore: true */ path);
  const stream = Readable.toWeb(
    createReadStream(/* turbopackIgnore: true */ path),
  ) as ReadableStream<Uint8Array>;
  return new Response(stream, {
    headers: {
      'Content-Type': 'video/mp4',
      'Content-Length': String(info.size),
      'Content-Disposition': `inline; filename="${slug}.mp4"`,
      'Cache-Control': 'no-store',
    },
  });
}
