import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { Readable } from 'node:stream';
import { signedVideoUrl, videoObject } from '../../../../../lib/cloud-video';
import { isSlug, videoPath } from '../../../../../lib/jobs';
import { ownsProject } from '../../../../../lib/ownership';
import { queuedRun, runner } from '../../../../../lib/projects-db';
import { requireApiUser } from '../../../../../lib/session';

/**
 * The finished MP4 for a project: streamed from disk, or, when it was made in the cloud and
 * this server has no copy, a redirect to a short-lived link to it in Cloud Storage.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const signedIn = await requireApiUser();
  if ('response' in signedIn) return signedIn.response;
  const { slug } = await params;
  if (!isSlug(slug)) return notFound();
  // Someone else's project looks exactly like one that doesn't exist.
  try {
    if (!(await ownsProject(slug, signedIn.user.id))) return notFound();
  } catch {
    return Response.json(
      { error: { code: 'DB_UNAVAILABLE', message: 'Could not reach the database.' } },
      { status: 503 },
    );
  }
  const path = videoPath(slug);
  if (!path) {
    if (runner() !== 'worker') return notFound();
    try {
      const queued = await queuedRun(slug);
      const object =
        queued?.state === 'succeeded' && queued.video ? videoObject(queued.video, slug) : null;
      if (!object) return notFound();
      const url = await signedVideoUrl(object);
      return new Response(null, {
        status: 302,
        headers: { Location: url, 'Cache-Control': 'no-store' },
      });
    } catch (err) {
      console.error(
        '[api/projects/video] could not get the cloud video:',
        err instanceof Error ? err.message : err,
      );
      return Response.json(
        { error: { code: 'VIDEO_UNAVAILABLE', message: 'Could not load the video. Try again.' } },
        { status: 503 },
      );
    }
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

function notFound() {
  return Response.json({ error: { code: 'NOT_FOUND', message: 'No video yet.' } }, { status: 404 });
}
