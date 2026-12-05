import { cloudJobStatus, isSlug, jobStatus } from '../../../../lib/jobs';
import { queuedRun, runner } from '../../../../lib/projects-db';

/** Progress of a video run: stage, done/failed, and the video once it exists. */
export async function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!isSlug(slug)) return notFound();
  let status: ReturnType<typeof jobStatus>;
  if (runner() === 'worker') {
    try {
      const queued = await queuedRun(slug);
      // No project folder here (the video is made in the cloud): the job alone has the status.
      status = jobStatus(slug, queued) ?? (queued ? cloudJobStatus(slug, queued) : null);
    } catch {
      return Response.json(
        { error: { code: 'DB_UNAVAILABLE', message: 'Could not reach the database.' } },
        { status: 503 },
      );
    }
  } else {
    status = jobStatus(slug);
  }
  if (!status) return notFound();
  return Response.json(status, { headers: { 'Cache-Control': 'no-store' } });
}

function notFound() {
  return Response.json(
    { error: { code: 'NOT_FOUND', message: 'No such project.' } },
    { status: 404 },
  );
}
