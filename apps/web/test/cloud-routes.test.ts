import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { userIdForEmail } from '../lib/allow-list';

// Signed in as an allowed user (Google sign-in replaced by a stand-in session).
vi.mock('../auth', () => ({ auth: async () => ({ user: { email: 'aman@example.com' } }) }));
process.env.AUTOZENLY_ALLOWED_EMAILS = 'aman@example.com';

// The status and video routes for a video made in the cloud: no project folder on this server.
const SLUG = 'web-abc123-0a1b2c';
const URI = `gs://autozenly-dev-videos/projects/${SLUG}/output/${SLUG}-v1.mp4`;
const m = vi.hoisted(() => ({
  queuedRun: vi.fn(),
  signedVideoUrl: vi.fn(async () => 'https://storage.googleapis.com/signed'),
}));
vi.mock('../lib/projects-db', async (orig) => ({
  ...(await orig<typeof import('../lib/projects-db')>()),
  runner: () => 'worker',
  ownerOfSlug: async () => userIdForEmail('aman@example.com'),
  queuedRun: m.queuedRun,
}));
vi.mock('../lib/cloud-video', async (orig) => ({
  ...(await orig<typeof import('../lib/cloud-video')>()),
  signedVideoUrl: m.signedVideoUrl,
}));
// SLUG has no folder here; WARM has the input.json this server wrote when it queued the video
// (a warm Vercel instance), but no render, since the video was made on Cloud Run.
const PDIR = mkdtempSync(join(tmpdir(), 'az-web-'));
const WARM = 'web-def456-0a1b2c';
mkdirSync(join(PDIR, WARM));
writeFileSync(join(PDIR, WARM, 'input.json'), '{}\n');
process.env.AUTOZENLY_PROJECTS_DIR = PDIR;
process.env.AUTOZENLY_GCS_BUCKET = 'autozenly-dev-videos';

const status = await import('../app/api/projects/[slug]/route');
const video = await import('../app/api/projects/[slug]/video/route');
const ctx = { params: Promise.resolve({ slug: SLUG }) };
const req = new Request(`http://127.0.0.1/api/projects/${SLUG}`);

describe('cloud video routes', () => {
  beforeEach(() => vi.clearAllMocks());

  it('reports progress from the job when there is no project folder', async () => {
    m.queuedRun.mockResolvedValue({ state: 'running' });
    const res = await status.GET(req, ctx);
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ status: 'running' });
  });

  it('reports done once the worker saved the video', async () => {
    m.queuedRun.mockResolvedValue({ state: 'succeeded', video: URI });
    expect(await (await status.GET(req, ctx)).json()).toMatchObject({ status: 'done' });
  });

  it('still says not found for a project nobody queued', async () => {
    m.queuedRun.mockResolvedValue(null);
    expect((await status.GET(req, ctx)).status).toBe(404);
  });

  it('redirects to a short-lived link for a finished cloud video', async () => {
    m.queuedRun.mockResolvedValue({ state: 'succeeded', video: URI });
    const res = await video.GET(req, ctx);
    expect(res.status).toBe(302);
    expect(res.headers.get('Location')).toBe('https://storage.googleapis.com/signed');
    expect(m.signedVideoUrl).toHaveBeenCalledWith(`projects/${SLUG}/output/${SLUG}-v1.mp4`);
  });

  it('never signs a link to a file outside this project', async () => {
    m.queuedRun.mockResolvedValue({
      state: 'succeeded',
      video: 'gs://autozenly-dev-videos/projects/web-zzz999-ffffff/output/x.mp4',
    });
    expect((await video.GET(req, ctx)).status).toBe(404);
    expect(m.signedVideoUrl).not.toHaveBeenCalled();
  });

  it('has no video while the job is still running', async () => {
    m.queuedRun.mockResolvedValue({ state: 'running' });
    expect((await video.GET(req, ctx)).status).toBe(404);
  });

  it('answers 503 without details when signing fails', async () => {
    m.queuedRun.mockResolvedValue({ state: 'succeeded', video: URI });
    m.signedVideoUrl.mockRejectedValueOnce(new Error('denied for web@secret-project'));
    const res = await video.GET(req, ctx);
    expect(res.status).toBe(503);
    expect(JSON.stringify(await res.json())).not.toContain('secret');
  });

  describe('on the instance that queued the video (folder without a render)', () => {
    const warmCtx = { params: Promise.resolve({ slug: WARM }) };
    const warmUri = `gs://autozenly-dev-videos/projects/${WARM}/output/${WARM}-v1.mp4`;

    it('shows a finished cloud video as done, not failed', async () => {
      m.queuedRun.mockResolvedValue({ state: 'succeeded', video: warmUri });
      expect(await (await status.GET(req, warmCtx)).json()).toMatchObject({
        status: 'done',
        video: `output/${WARM}-v1.mp4`,
      });
    });

    it('plays it from the cloud', async () => {
      m.queuedRun.mockResolvedValue({ state: 'succeeded', video: warmUri });
      expect((await video.GET(req, warmCtx)).status).toBe(302);
    });

    it("shows the job's own error when it failed", async () => {
      m.queuedRun.mockResolvedValue({ state: 'failed', error: 'az make exited (code 1)' });
      expect(await (await status.GET(req, warmCtx)).json()).toMatchObject({
        status: 'failed',
        error: 'az make exited (code 1)',
      });
    });

    it('shows running while the job runs', async () => {
      m.queuedRun.mockResolvedValue({ state: 'running' });
      expect(await (await status.GET(req, warmCtx)).json()).toMatchObject({ status: 'running' });
    });
  });
});
