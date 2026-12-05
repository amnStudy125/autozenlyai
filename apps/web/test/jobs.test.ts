import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  armTimeLimit,
  isSlug,
  jobStatus,
  jobTimeLimitMs,
  stopRunHard,
  videoPath,
} from '../lib/jobs';

let tmpProjects: string;
let prevProjectsDir: string | undefined;

const g = globalThis as unknown as {
  __azJobs?: {
    running: { slug: string; child: { kill: () => void } } | null;
    finished: Map<string, unknown>;
  };
};

function writeProject(slug: string, state: unknown) {
  const dir = join(tmpProjects, slug);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'input.json'), '{}\n');
  if (state !== undefined) {
    writeFileSync(
      join(dir, 'state.json'),
      typeof state === 'string' ? state : JSON.stringify(state),
    );
  }
  return dir;
}

const baseUsage = { llmCalls: 1, ttsChars: 100, sttSec: 30, images: 0 };

const doneSteps = {
  plan: { status: 'done' },
  voice: { status: 'done' },
  timing: { status: 'done' },
  images: { status: 'done' },
  compose: { status: 'done' },
  render: { status: 'done' },
};

beforeEach(() => {
  tmpProjects = mkdtempSync(join(tmpdir(), 'az-jobs-test-'));
  prevProjectsDir = process.env.AUTOZENLY_PROJECTS_DIR;
  process.env.AUTOZENLY_PROJECTS_DIR = tmpProjects;
  if (g.__azJobs) {
    g.__azJobs.running = null;
    g.__azJobs.finished.clear();
  }
});

afterEach(() => {
  if (prevProjectsDir === undefined) delete process.env.AUTOZENLY_PROJECTS_DIR;
  else process.env.AUTOZENLY_PROJECTS_DIR = prevProjectsDir;
  if (g.__azJobs) {
    g.__azJobs.running = null;
    g.__azJobs.finished.clear();
  }
  rmSync(tmpProjects, { recursive: true, force: true });
});

describe('isSlug', () => {
  it('accepts generated web slugs and rejects traversal or CLI slugs', () => {
    expect(isSlug('web-mwrov2p5-9eff97')).toBe(true);
    expect(isSlug('why-is-the-sky-blue')).toBe(false);
    expect(isSlug('../web-mwrov2p5-9eff97')).toBe(false);
    expect(isSlug('web-mwrov2p5-9eff97/../../etc')).toBe(false);
  });
});

describe('jobStatus', () => {
  it('returns null when project does not exist', () => {
    expect(jobStatus('web-abc123-123456')).toBeNull();
  });

  it('handles corrupt state.json without throwing', () => {
    writeProject('web-abc123-123456', '{not valid json');
    const st = jobStatus('web-abc123-123456');
    expect(st?.status).toBe('failed');
  });

  it('surfaces a failed step immediately even if the child process is still alive', () => {
    const slug = 'web-abc123-123456';
    writeProject(slug, {
      slug,
      usage: baseUsage,
      steps: {
        ...doneSteps,
        render: {
          status: 'failed',
          error: { code: 'RENDER_FAIL', message: 'Chromium crashed', retryable: false },
        },
      },
      renders: [],
    });
    let killed = false;
    if (g.__azJobs) {
      g.__azJobs.running = {
        slug,
        child: {
          kill: () => {
            killed = true;
          },
        },
      };
    }

    const st = jobStatus(slug);
    expect(st?.status).toBe('failed');
    expect(st?.error).toBe('Chromium crashed');
    expect(killed).toBe(true);
    expect(g.__azJobs?.running).toBeNull();
  });
});

describe('videoPath', () => {
  it('returns the MP4 path when inside the project directory', () => {
    const slug = 'web-abc123-123456';
    const dir = writeProject(slug, {
      slug,
      usage: baseUsage,
      steps: doneSteps,
      renders: [{ version: 1, composeHash: 'abc', video: 'output/video.mp4' }],
    });
    mkdirSync(join(dir, 'output'), { recursive: true });
    writeFileSync(join(dir, 'output', 'video.mp4'), 'mp4');

    expect(videoPath(slug)).toBe(join(dir, 'output', 'video.mp4'));
  });

  it('blocks sibling prefix traversal like ../<slug>-other/secret.mp4', () => {
    const slug = 'web-abc123-123456';
    const sibling = join(tmpProjects, `${slug}-other`);
    mkdirSync(sibling, { recursive: true });
    writeFileSync(join(sibling, 'secret.mp4'), 'secret');

    writeProject(slug, {
      slug,
      usage: baseUsage,
      steps: doneSteps,
      renders: [{ version: 1, composeHash: 'abc', video: `../${slug}-other/secret.mp4` }],
    });

    expect(videoPath(slug)).toBeNull();
  });
});

describe('time limit', () => {
  it('defaults to 10 minutes and reads AUTOZENLY_JOB_TIMEOUT_MS', () => {
    const prev = process.env.AUTOZENLY_JOB_TIMEOUT_MS;
    delete process.env.AUTOZENLY_JOB_TIMEOUT_MS;
    expect(jobTimeLimitMs()).toBe(600_000);
    process.env.AUTOZENLY_JOB_TIMEOUT_MS = '1500';
    expect(jobTimeLimitMs()).toBe(1500);
    process.env.AUTOZENLY_JOB_TIMEOUT_MS = 'nope';
    expect(jobTimeLimitMs()).toBe(600_000);
    if (prev === undefined) delete process.env.AUTOZENLY_JOB_TIMEOUT_MS;
    else process.env.AUTOZENLY_JOB_TIMEOUT_MS = prev;
  });

  it('stops a hung run, frees the slot and reports the time limit', async () => {
    const slug = 'web-hung-abc123';
    writeProject(slug, {
      slug,
      steps: { plan: { status: 'running' } },
      usage: baseUsage,
      renders: [],
    });
    const child = spawn('sh', ['-c', 'sleep 30 & sleep 30; wait'], { detached: true });
    const exited = new Promise((r) => child.on('exit', r));
    // biome-ignore lint/style/noNonNullAssertion: set up by the module under test
    g.__azJobs!.running = { slug, child } as never;
    armTimeLimit(slug, child, 100);

    expect(jobStatus(slug)?.status).toBe('running');
    await exited;
    expect(g.__azJobs?.running).toBeNull();
    const s = jobStatus(slug);
    expect(s?.status).toBe('failed');
    expect(s?.error).toMatch(/took longer than 0\.?\d* ?s|took longer than \d+ s/);
  });

  it('does nothing when the run finished in time', async () => {
    const slug = 'web-quick-abc123';
    writeProject(slug, undefined);
    const child = spawn('sh', ['-c', 'exit 0'], { detached: true });
    // biome-ignore lint/style/noNonNullAssertion: set up by the module under test
    g.__azJobs!.running = { slug, child } as never;
    const timer = armTimeLimit(slug, child, 200);
    await new Promise((r) => child.on('exit', r));
    // What startJob's exit handler does: clear the timer and free the slot.
    clearTimeout(timer);
    // biome-ignore lint/style/noNonNullAssertion: set up by the module under test
    g.__azJobs!.running = null;
    await new Promise((r) => setTimeout(r, 300));
    expect(g.__azJobs?.finished.get(slug)).toBeUndefined();
  });

  it('stopRunHard force-kills a group that ignores SIGTERM', async () => {
    const child = spawn('sh', ['-c', "trap '' TERM; sleep 30 & wait"], { detached: true });
    const exited = new Promise<NodeJS.Signals | null>((r) => child.on('exit', (_c, sig) => r(sig)));
    await new Promise((r) => setTimeout(r, 100));
    stopRunHard(child, 200);
    expect(await exited).toBe('SIGKILL');
  });
});
