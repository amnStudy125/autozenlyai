import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { jobStatus } from '../lib/jobs';
import { runner } from '../lib/projects-db';

const SLUG = 'web-abc123-0a1b2c';

beforeAll(() => {
  const dir = mkdtempSync(join(tmpdir(), 'az-status-'));
  process.env.AUTOZENLY_PROJECTS_DIR = dir;
  mkdirSync(join(dir, SLUG));
  writeFileSync(join(dir, SLUG, 'input.json'), '{}');
});

describe('jobStatus for worker runs', () => {
  it('is running while the job is queued or running', () => {
    expect(jobStatus(SLUG, { state: 'queued' })?.status).toBe('running');
    expect(jobStatus(SLUG, { state: 'running' })?.status).toBe('running');
  });
  it('reports the job error when it failed', () => {
    const s = jobStatus(SLUG, { state: 'failed', error: 'az make exited (code 1)' });
    expect(s).toMatchObject({ status: 'failed', error: 'az make exited (code 1)' });
  });
  it('fails clearly when the job is missing or finished without a video', () => {
    expect(jobStatus(SLUG, null)?.error).toMatch(/not in the queue/);
    expect(jobStatus(SLUG, { state: 'succeeded' })?.error).toMatch(/without a video/);
  });
});

describe('runner', () => {
  it('uses the worker only when asked and a database is set', () => {
    expect(runner({})).toBe('inproc');
    expect(runner({ AUTOZENLY_RUNNER: 'worker' })).toBe('inproc');
    expect(runner({ AUTOZENLY_RUNNER: 'worker', MONGODB_URI: 'mongodb://127.0.0.1' })).toBe(
      'worker',
    );
  });
});
