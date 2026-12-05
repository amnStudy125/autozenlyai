import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { videoObject } from '../lib/cloud-video';
import { vercelAuthClient } from '../lib/cloud-worker';
import { cloudJobStatus, projectsDir } from '../lib/jobs';

const SLUG = 'web-abc123-0a1b2c';
const ENV = { AUTOZENLY_GCS_BUCKET: 'autozenly-dev-videos' };
const URI = `gs://autozenly-dev-videos/projects/${SLUG}/output/${SLUG}-v1.mp4`;

describe('videoObject', () => {
  it("accepts only this project's finished video in our bucket", () => {
    expect(videoObject(URI, SLUG, ENV)).toBe(`projects/${SLUG}/output/${SLUG}-v1.mp4`);
  });
  it('refuses anything else', () => {
    for (const bad of [
      URI.replace('autozenly-dev-videos', 'someone-else'),
      URI.replace(SLUG, 'web-zzz999-ffffff'),
      `gs://autozenly-dev-videos/projects/${SLUG}/output/../secret.mp4`,
      `gs://autozenly-dev-videos/projects/${SLUG}/output/${SLUG}-v1.jpg`,
      `gs://autozenly-dev-videos/projects/${SLUG}/${SLUG}-v1.mp4`,
      `gs://autozenly-dev-videos/projects/${SLUG}/output/a/b.mp4`,
      'https://evil.example/x.mp4',
    ]) {
      expect(videoObject(bad, SLUG, ENV)).toBeNull();
    }
    expect(videoObject(URI, SLUG, {})).toBeNull();
  });
});

describe('cloudJobStatus', () => {
  it('shows a queued or running job as running', () => {
    expect(cloudJobStatus(SLUG, { state: 'queued' })).toMatchObject({
      status: 'running',
      stage: 0,
    });
    expect(cloudJobStatus(SLUG, { state: 'running' }).status).toBe('running');
  });
  it('shows a finished job with its cloud video as done', () => {
    const s = cloudJobStatus(SLUG, { state: 'succeeded', video: URI });
    expect(s).toMatchObject({ status: 'done', video: `output/${SLUG}-v1.mp4` });
    expect(JSON.stringify(s)).not.toContain('gs://');
    expect(s.stage).toBe(s.stages.length);
  });
  it('fails a finished job without a cloud video, and passes on job errors', () => {
    expect(cloudJobStatus(SLUG, { state: 'succeeded' }).status).toBe('failed');
    // The video route only plays succeeded jobs, so a failed upload is shown as failed.
    expect(
      cloudJobStatus(SLUG, { state: 'failed', code: 'UPLOAD_FAILED', video: URI }).status,
    ).toBe('failed');
    expect(cloudJobStatus(SLUG, { state: 'failed', error: 'boom' })).toMatchObject({
      status: 'failed',
      error: 'boom',
    });
    expect(
      cloudJobStatus(SLUG, { state: 'failed', code: 'UPLOAD_FAILED', error: 'pnpm worker upload' })
        .error,
    ).not.toContain('pnpm');
  });
});

describe('projectsDir', () => {
  it('uses AUTOZENLY_PROJECTS_DIR first', () => {
    expect(projectsDir({ AUTOZENLY_PROJECTS_DIR: '/data/p', VERCEL: '1' })).toBe('/data/p');
  });
  it('uses the temp folder on Vercel, where nothing else is writable', () => {
    expect(projectsDir({ VERCEL: '1' })).toBe(join(tmpdir(), 'autozenly-projects'));
  });
  it('uses the repository folder elsewhere', () => {
    expect(projectsDir({})).toMatch(/projects$/);
    expect(projectsDir({})).not.toBe(join(tmpdir(), 'autozenly-projects'));
  });
});

describe('vercelAuthClient', () => {
  it('is null without the Vercel sign-in settings (Google default sign-in)', () => {
    expect(vercelAuthClient({})).toBeNull();
  });
  it('builds a sign-in client without calling anything', () => {
    const client = vercelAuthClient(
      {
        GCP_WORKLOAD_IDENTITY_PROVIDER:
          'projects/123/locations/global/workloadIdentityPools/vercel/providers/vercel',
        GCP_SERVICE_ACCOUNT_EMAIL: 'autozenly-web@autozenly-dev.iam.gserviceaccount.com',
      },
      async () => 'jwt',
    );
    expect(client?.getServiceAccountEmail()).toBe(
      'autozenly-web@autozenly-dev.iam.gserviceaccount.com',
    );
  });
});
