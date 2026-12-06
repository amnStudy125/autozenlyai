import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { userIdForEmail } from '../lib/allow-list';

// Who the stand-in Google session says is signed in (null: nobody).
const s = vi.hoisted(() => ({
  email: null as string | null,
  listProjects: vi.fn(async () => []),
}));
vi.mock('../auth', () => ({
  auth: async () => (s.email ? { user: { email: s.email, name: 'Test' } } : null),
}));
vi.mock('next/navigation', () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT ${url}`);
  },
}));
vi.mock('../lib/projects-db', async (orig) => ({
  ...(await orig<typeof import('../lib/projects-db')>()),
  dbEnabled: () => true,
  runner: () => 'inproc',
  ownerOfSlug: async () => null,
  listProjects: s.listProjects,
}));

const ALLOWED = 'aman@example.com';
process.env.AUTOZENLY_ALLOWED_EMAILS = ALLOWED;

// Two finished-looking project folders: one Aman's, one someone else's.
const PDIR = mkdtempSync(join(tmpdir(), 'az-auth-'));
const MINE = 'web-aaa111-0a1b2c';
const THEIRS = 'web-bbb222-0a1b2c';
for (const [slug, owner] of [
  [MINE, userIdForEmail(ALLOWED)],
  [THEIRS, userIdForEmail('someone@example.com')],
] as const) {
  mkdirSync(join(PDIR, slug));
  writeFileSync(join(PDIR, slug, 'input.json'), '{}\n');
  writeFileSync(join(PDIR, slug, 'owner.json'), JSON.stringify({ userId: owner }));
}
process.env.AUTOZENLY_PROJECTS_DIR = PDIR;

const projects = await import('../app/api/projects/route');
const status = await import('../app/api/projects/[slug]/route');
const video = await import('../app/api/projects/[slug]/video/route');
const planRoute = await import('../app/api/plan/route');
const reviseRoute = await import('../app/api/revise/route');
const live = await import('../app/api/live/route');
const estimate = await import('../app/api/live/estimate/route');
const settings = await import('../app/api/settings/status/route');
const health = await import('../app/api/health/route');
const { requirePageUser } = await import('../lib/session');

const ctx = (slug: string) => ({ params: Promise.resolve({ slug }) });
const get = (path: string) => new Request(`http://localhost:3000${path}`);
const post = (path: string, body: unknown = {}) =>
  new Request(`http://localhost:3000${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:3000' },
    body: JSON.stringify(body),
  });

const protectedCalls: [string, () => Promise<Response>][] = [
  ['GET /api/projects', () => projects.GET()],
  ['POST /api/projects', () => projects.POST(post('/api/projects'))],
  ['GET /api/projects/[slug]', () => status.GET(get(`/api/projects/${MINE}`), ctx(MINE))],
  [
    'GET /api/projects/[slug]/video',
    () => video.GET(get(`/api/projects/${MINE}/video`), ctx(MINE)),
  ],
  ['POST /api/plan', () => planRoute.POST(post('/api/plan'))],
  ['POST /api/revise', () => reviseRoute.POST(post('/api/revise'))],
  ['GET /api/live', () => live.GET()],
  ['POST /api/live/estimate', () => estimate.POST(post('/api/live/estimate'))],
  ['GET /api/settings/status', () => settings.GET()],
];

describe('route protection', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    s.email = null;
  });

  for (const [name, call] of protectedCalls) {
    it(`${name}: 401 JSON when signed out`, async () => {
      const res = await call();
      expect(res.status).toBe(401);
      expect((await res.json()).error.code).toBe('UNAUTHORIZED');
    });

    it(`${name}: 401 JSON for a signed-in account not on the allow-list`, async () => {
      s.email = 'stranger@example.com';
      expect((await call()).status).toBe(401);
    });
  }

  it('locks out a signed-in user whose email was removed from the list', async () => {
    s.email = ALLOWED;
    expect((await live.GET()).status).toBe(200);
    process.env.AUTOZENLY_ALLOWED_EMAILS = '';
    try {
      expect((await live.GET()).status).toBe(401);
    } finally {
      process.env.AUTOZENLY_ALLOWED_EMAILS = ALLOWED;
    }
  });

  it('lets an allowed user through', async () => {
    s.email = 'AMAN@example.com';
    expect((await live.GET()).status).toBe(200);
    expect((await settings.GET()).status).toBe(200);
  });

  it('keeps the health check public', async () => {
    expect((await health.GET()).status).toBe(200);
  });

  it('sends signed-out visitors of pages to /signin', async () => {
    await expect(requirePageUser()).rejects.toThrow('REDIRECT /signin');
    s.email = 'stranger@example.com';
    await expect(requirePageUser()).rejects.toThrow('REDIRECT /signin');
    s.email = ALLOWED;
    await expect(requirePageUser()).resolves.toMatchObject({ email: ALLOWED });
  });
});

describe('project ownership', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    s.email = ALLOWED;
  });

  it('shows a user their own project', async () => {
    const res = await status.GET(get(`/api/projects/${MINE}`), ctx(MINE));
    expect(res.status).toBe(200);
  });

  it("hides someone else's project as not found", async () => {
    expect((await status.GET(get(`/api/projects/${THEIRS}`), ctx(THEIRS))).status).toBe(404);
    expect((await video.GET(get(`/api/projects/${THEIRS}/video`), ctx(THEIRS))).status).toBe(404);
  });

  it('hides projects with no owner on record', async () => {
    const slug = 'web-ccc333-0a1b2c';
    mkdirSync(join(PDIR, slug));
    writeFileSync(join(PDIR, slug, 'input.json'), '{}\n');
    expect((await status.GET(get(`/api/projects/${slug}`), ctx(slug))).status).toBe(404);
  });

  it("lists only the signed-in user's projects", async () => {
    const res = await projects.GET();
    expect(res.status).toBe(200);
    expect(s.listProjects).toHaveBeenCalledWith(userIdForEmail(ALLOWED), expect.any(Function));
  });
});
