import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// /api/plan and /api/revise in live mode, with the real model replaced by stand-ins.
const storyboard = JSON.parse(
  readFileSync(join(__dirname, 'fixtures', 'storyboard.json'), 'utf8'),
) as { settings: unknown };
const s = vi.hoisted(() => ({
  email: 'aman@example.com',
  live: true,
  plan: vi.fn(),
  revise: vi.fn(),
}));
vi.mock('../auth', () => ({ auth: async () => ({ user: { email: s.email } }) }));
vi.mock('../lib/plan-context', () => ({
  planContext: () => ({ ctx: {}, live: s.live }),
}));
vi.mock('../lib/projects-db', async (orig) => ({
  ...(await orig<typeof import('../lib/projects-db')>()),
  dbEnabled: () => false,
}));
vi.mock('@autozenly/pipeline', async (orig) => ({
  ...(await orig<typeof import('@autozenly/pipeline')>()),
  plan: s.plan,
  revise: s.revise,
}));

const planRoute = await import('../app/api/plan/route');
const reviseRoute = await import('../app/api/revise/route');

function req(path: string, body: unknown) {
  return new Request(`http://localhost:3000${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:3000' },
    body: JSON.stringify(body),
  });
}
const plan = () =>
  planRoute.POST(
    req('/api/plan', { mode: 'topic', topic: 'How tea is made', settings: storyboard.settings }),
  );
const revise = () =>
  reviseRoute.POST(req('/api/revise', { instruction: 'Make it shorter', storyboard }));

describe('live script-writing limit (per user, per day)', () => {
  const saved = { ...process.env };

  beforeEach(() => {
    vi.clearAllMocks();
    (globalThis as { __azUsage?: unknown }).__azUsage = undefined;
    s.email = 'aman@example.com';
    s.live = true;
    s.plan.mockResolvedValue(storyboard);
    s.revise.mockResolvedValue({ summary: 'ok', patch: [], storyboard });
    process.env = {
      ...saved,
      AUTOZENLY_ALLOWED_EMAILS: 'aman@example.com,friend@example.com',
      AUTOZENLY_MAX_PLANS_PER_DAY: '3',
    };
  });

  it('counts plans and revisions together, then returns 429', async () => {
    expect((await plan()).status).toBe(200);
    expect((await revise()).status).toBe(200);
    expect((await plan()).status).toBe(200);
    const res = await revise();
    expect(res.status).toBe(429);
    const body = await res.json();
    expect(body.error.code).toBe('PLAN_DAILY_LIMIT');
    expect(body.error.message).toContain("today's 3 live script requests");
    expect(s.plan).toHaveBeenCalledTimes(2);
    expect(s.revise).toHaveBeenCalledTimes(1);
  });

  it('gives each user their own count', async () => {
    for (let i = 0; i < 3; i++) await plan();
    expect((await plan()).status).toBe(429);
    s.email = 'friend@example.com';
    expect((await plan()).status).toBe(200);
  });

  it('does not count offline (stand-in) script writing', async () => {
    s.live = false;
    for (let i = 0; i < 5; i++) expect((await plan()).status).toBe(200);
  });

  it('refuses live script writing on Vercel or in production without a database', async () => {
    process.env.VERCEL = '1';
    const res = await plan();
    expect(res.status).toBe(503);
    expect((await res.json()).error.code).toBe('PLAN_LIMIT_UNAVAILABLE');
    delete process.env.VERCEL;
    (process.env as Record<string, string>).NODE_ENV = 'production';
    expect((await revise()).status).toBe(503);
    expect(s.plan).not.toHaveBeenCalled();
    expect(s.revise).not.toHaveBeenCalled();
  });
});
