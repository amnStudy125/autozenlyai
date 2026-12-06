import { cloudJobStatus, isSlug, jobStatus } from '../../../../lib/jobs';
import { ownsProject } from '../../../../lib/ownership';
import { queuedRun, runner } from '../../../../lib/projects-db';
import { requireApiUser } from '../../../../lib/session';

/** Progress of a video run: stage, done/failed, and the video once it exists. */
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
  let status: ReturnType<typeof jobStatus>;
  if (runner() === 'worker') {
    try {
      const queued = await queuedRun(slug);
      const local = jobStatus(slug, queued);
      const finished = queued?.state === 'succeeded' || queued?.state === 'failed';
      // A folder here without a finished render (e.g. the copy this Vercel instance wrote when
      // the video was queued, while it was made on Cloud Run) can't tell how the job ended: the
      // job can. With no folder at all, the job alone has the status.
      status =
        queued && (finished ? local?.status !== 'done' : !local)
          ? cloudJobStatus(slug, queued)
          : local;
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
