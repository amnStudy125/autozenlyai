import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// Signed in as an allowed user (Google sign-in replaced by a stand-in session).
vi.mock('../auth', () => ({ auth: async () => ({ user: { email: 'aman@example.com' } }) }));
process.env.AUTOZENLY_ALLOWED_EMAILS = 'aman@example.com';

// The route with the database, the project folder and Cloud Run replaced by stand-ins.
const m = vi.hoisted(() => ({
  queueRun: vi.fn(async () => 'job-1'),
  writeOwner: vi.fn(),
  failQueuedJob: vi.fn(async () => true),
  startWorkerJob: vi.fn(async () => {}),
  workerJobName: vi.fn((): string | null => 'projects/p-12345/locations/r/jobs/j'),
}));
vi.mock('../lib/projects-db', async (orig) => ({
  ...(await orig<typeof import('../lib/projects-db')>()),
  runner: () => 'worker',
  queueRun: m.queueRun,
  failQueuedJob: m.failQueuedJob,
}));
vi.mock('../lib/jobs', async (orig) => ({
  ...(await orig<typeof import('../lib/jobs')>()),
  writeProject: () => ({
    slug: 'web-abc123-0a1b2c',
    pDir: '/p',
    files: { input: {}, storyboard: {} },
  }),
}));
vi.mock('../lib/ownership', () => ({ writeOwner: m.writeOwner }));
vi.mock('../lib/cloud-worker', () => ({
  startWorkerJob: m.startWorkerJob,
  workerJobName: m.workerJobName,
}));

const { POST } = await import('../app/api/projects/route');

// A storyboard that passes validation: the offline sample the pipeline makes without AI.
const storyboard = JSON.parse(
  readFileSync(join(__dirname, 'fixtures', 'storyboard.json'), 'utf8'),
) as { settings: unknown };

function post() {
  return POST(
    new Request('http://127.0.0.1:3000/api/projects', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: 'http://127.0.0.1:3000' },
      body: JSON.stringify({
        mode: 'topic',
        topic: 'How tea is made',
        settings: storyboard.settings,
        storyboard,
      }),
    }),
  );
}

describe('POST /api/projects with the cloud video maker', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    m.failQueuedJob.mockResolvedValue(true);
    m.workerJobName.mockReturnValue('projects/p-12345/locations/r/jobs/j');
    m.startWorkerJob.mockResolvedValue(undefined);
  });

  it('queues the video and starts the video maker', async () => {
    const res = await post();
    expect(res.status).toBe(202);
    expect(await res.json()).toMatchObject({ queued: true });
    expect(m.startWorkerJob).toHaveBeenCalledWith('projects/p-12345/locations/r/jobs/j');
  });

  it('starts nothing when the cloud video maker is not set up', async () => {
    m.workerJobName.mockReturnValue(null);
    const res = await post();
    expect(res.status).toBe(202);
    expect(m.startWorkerJob).not.toHaveBeenCalled();
  });

  it('fails the queued video with a plain message when the start fails', async () => {
    m.startWorkerJob.mockRejectedValue(new Error('HTTP 403: account web@secret-project'));
    const res = await post();
    expect(res.status).toBe(503);
    const body = await res.json();
    expect(body.error.code).toBe('WORKER_START_FAILED');
    expect(JSON.stringify(body)).not.toContain('secret-project');
    expect(m.failQueuedJob).toHaveBeenCalledWith('job-1', expect.not.stringContaining('secret'));
  });

  it('reports success when a worker already took the video, so nobody pays twice', async () => {
    m.startWorkerJob.mockRejectedValue(new Error('timed out'));
    m.failQueuedJob.mockResolvedValue(false);
    const res = await post();
    expect(res.status).toBe(202);
    expect(await res.json()).toMatchObject({ queued: true });
  });
});
