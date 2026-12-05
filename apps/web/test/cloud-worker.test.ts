import { describe, expect, it, vi } from 'vitest';
import { accessToken, startWorkerJob, workerJobName } from '../lib/cloud-worker';

const JOB = 'projects/autozenly-dev/locations/us-central1/jobs/autozenly-worker';

describe('workerJobName', () => {
  it('is null when the cloud video maker is not set up', () => {
    expect(workerJobName({})).toBeNull();
    expect(workerJobName({ AUTOZENLY_WORKER_JOB: '  ' })).toBeNull();
  });
  it('accepts a full job name', () => {
    expect(workerJobName({ AUTOZENLY_WORKER_JOB: ` ${JOB} ` })).toBe(JOB);
  });
  it('rejects anything that is not a job name', () => {
    for (const bad of [
      'autozenly-worker',
      'projects/autozenly-dev/locations/us-central1/services/x',
      `${JOB}/executions`,
      'https://run.googleapis.com/v2/projects/a/locations/b/jobs/c',
    ]) {
      expect(() => workerJobName({ AUTOZENLY_WORKER_JOB: bad })).toThrow(/AUTOZENLY_WORKER_JOB/);
    }
  });
});

describe('accessToken', () => {
  it('needs both Vercel sign-in settings, well formed', async () => {
    await expect(
      accessToken({ GCP_SERVICE_ACCOUNT_EMAIL: 'a@b.iam.gserviceaccount.com' }, async () => 'jwt'),
    ).rejects.toThrow(/both/);
    await expect(
      accessToken(
        {
          GCP_WORKLOAD_IDENTITY_PROVIDER: 'not-a-provider',
          GCP_SERVICE_ACCOUNT_EMAIL: 'a@b.iam.gserviceaccount.com',
        },
        async () => 'jwt',
      ),
    ).rejects.toThrow(/both/);
  });
  it("needs Vercel's own OIDC token when Vercel sign-in is set up", async () => {
    const env = {
      GCP_WORKLOAD_IDENTITY_PROVIDER:
        'projects/123/locations/global/workloadIdentityPools/vercel/providers/vercel',
      GCP_SERVICE_ACCOUNT_EMAIL: 'web@autozenly-dev.iam.gserviceaccount.com',
    };
    await expect(
      accessToken(env, async () => {
        throw new Error('not on Vercel');
      }),
    ).rejects.toThrow(/OIDC token/);
    await expect(accessToken(env, async () => '')).rejects.toThrow(/OIDC token/);
  });
});

describe('startWorkerJob', () => {
  it('asks Cloud Run to run the job with the token', async () => {
    const fetchFn = vi.fn(async () => new Response('{}', { status: 200 }));
    await startWorkerJob(JOB, { token: async () => 'tok', fetchFn: fetchFn as never });
    const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(`https://run.googleapis.com/v2/${JOB}:run`);
    expect(init.method).toBe('POST');
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer tok');
  });
  it('throws a short reason when Cloud Run refuses', async () => {
    const fetchFn = async () =>
      new Response(JSON.stringify({ error: { message: 'Permission denied' } }), { status: 403 });
    await expect(
      startWorkerJob(JOB, { token: async () => 'tok', fetchFn: fetchFn as never }),
    ).rejects.toThrow('Cloud Run refused to start the video maker (HTTP 403: Permission denied).');
  });
  it('passes on a sign-in failure without calling Cloud Run', async () => {
    const fetchFn = vi.fn();
    await expect(
      startWorkerJob(JOB, {
        token: async () => {
          throw new Error('no credentials');
        },
        fetchFn: fetchFn as never,
      }),
    ).rejects.toThrow('no credentials');
    expect(fetchFn).not.toHaveBeenCalled();
  });
});
