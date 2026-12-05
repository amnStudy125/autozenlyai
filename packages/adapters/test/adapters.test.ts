import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { LLMOutputError } from '@autozenly/core';
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { ElevenLabsTTS, elevenLabsCredits } from '../src/elevenlabs';
import { FakeImageGen, FakeTTS, gradientPng, toneWav } from '../src/fakes';
import { parseJSON } from '../src/gemini';
import { HiggsfieldImageGen } from '../src/higgsfield';
import { LocalStorage } from '../src/local-storage';
import { OpenRouterLLM } from '../src/openrouter';

const dir = mkdtempSync(join(tmpdir(), 'az-storage-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe('LocalStorage', () => {
  const s = new LocalStorage(dir);

  it('round-trips files in nested folders', async () => {
    await s.put('audio/s1.wav', new Uint8Array([1, 2, 3]));
    expect(await s.exists('audio/s1.wav')).toBe(true);
    expect(Array.from((await s.get('audio/s1.wav')) ?? [])).toEqual([1, 2, 3]);
    await s.delete('audio/s1.wav');
    expect(await s.get('audio/s1.wav')).toBeNull();
  });

  it('refuses keys that escape the project folder', () => {
    expect(() => s.path('../outside.txt')).toThrow();
  });
});

describe('parseJSON', () => {
  const schema = z.object({ n: z.number() });

  it('returns valid data', () => {
    expect(parseJSON('{"n":1}', schema)).toEqual({ n: 1 });
  });

  it('throws LLMOutputError with the raw text and field paths', () => {
    try {
      parseJSON('{"n":"x"}', schema);
      expect.unreachable();
    } catch (e) {
      expect(e).toBeInstanceOf(LLMOutputError);
      expect((e as LLMOutputError).issues).toContain('n:');
      expect((e as LLMOutputError).raw).toBe('{"n":"x"}');
    }
    expect(() => parseJSON('not json', schema)).toThrow(LLMOutputError);
  });
});

describe('FakeTTS', () => {
  it('makes a WAV at ~2.5 words per second with character timings', async () => {
    const r = await new FakeTTS().synthesize(
      'one two three four five',
      { id: 'x' },
      {
        model: 'm',
        speed: 1,
      },
    );
    expect(r.format).toBe('wav');
    expect(r.durationMs).toBe(2000);
    expect(Buffer.from(r.audio.slice(0, 4)).toString()).toBe('RIFF');
    expect(r.charTimings?.filter((c) => c.char !== ' ').length).toBe(19);
  });

  it('writes a correctly sized WAV header', () => {
    const wav = toneWav(1000);
    expect(wav.byteLength).toBe(44 + 22_050 * 2);
  });
});

describe('OpenRouterLLM', () => {
  const schema = z.object({ status: z.literal('ok'), n: z.number() });
  const prompt = { system: 'sys', user: 'hi' };
  const reply = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
  afterEach(() => vi.unstubAllGlobals());

  it('sends a JSON-schema request and parses fenced JSON', async () => {
    const calls: { body: { model: string; response_format: { type: string } } }[] = [];
    vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
      calls.push({ body: JSON.parse(init.body as string) });
      return reply({ choices: [{ message: { content: '```json\n{"status":"ok","n":3}\n```' } }] });
    });
    const llm = new OpenRouterLLM({ apiKey: 'k', model: 'anthropic/claude-sonnet-5.5' });
    expect(await llm.generateJSON(prompt, schema)).toEqual({ status: 'ok', n: 3 });
    expect(calls[0]?.body.model).toBe('anthropic/claude-sonnet-5.5');
    expect(calls[0]?.body.response_format.type).toBe('json_schema');
    expect(llm.modelId).toBe('openrouter:anthropic/claude-sonnet-5.5');
  });

  it('falls back to JSON mode when the model rejects json_schema', async () => {
    const types: string[] = [];
    vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
      const body = JSON.parse(init.body as string);
      types.push(body.response_format.type);
      return body.response_format.type === 'json_schema'
        ? reply({ error: { message: 'response_format json_schema not supported' } }, 400)
        : reply({ choices: [{ message: { content: '{"status":"ok","n":1}' } }] });
    });
    const llm = new OpenRouterLLM({ apiKey: 'k', model: 'deepseek/x' });
    expect(await llm.generateJSON(prompt, schema)).toEqual({ status: 'ok', n: 1 });
    expect(types).toEqual(['json_schema', 'json_object']);
  });

  it('turns an upstream error into a retryable StepError', async () => {
    vi.stubGlobal('fetch', async () => reply({ error: { code: 503, message: 'overloaded' } }));
    const llm = new OpenRouterLLM({ apiKey: 'k', model: 'm' });
    await expect(llm.generateJSON(prompt, schema)).rejects.toMatchObject({
      code: 'OPENROUTER_ERROR_503',
      retryable: true,
    });
  });

  it('rejects a bad key without retrying', async () => {
    vi.stubGlobal('fetch', async () => reply({ error: { message: 'No auth' } }, 401));
    const llm = new OpenRouterLLM({ apiKey: 'bad', model: 'm' });
    await expect(llm.generateJSON(prompt, schema)).rejects.toMatchObject({
      code: 'OPENROUTER_HTTP_401',
      retryable: false,
    });
  });
});

describe('OpenRouterLLM empty replies', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('does not retry a reply cut off by length', async () => {
    vi.stubGlobal(
      'fetch',
      async () =>
        new Response(
          JSON.stringify({ choices: [{ message: { content: '' }, finish_reason: 'length' }] }),
        ),
    );
    const llm = new OpenRouterLLM({ apiKey: 'k', model: 'm' });
    await expect(llm.generateJSON({ system: 's', user: 'u' }, z.object({}))).rejects.toMatchObject({
      code: 'OPENROUTER_EMPTY',
      retryable: false,
    });
  });
});

describe('OpenRouterLLM schema portability', () => {
  afterEach(() => vi.unstubAllGlobals());
  const union = z.discriminatedUnion('status', [
    z.object({ status: z.literal('ok'), n: z.number() }),
    z.object({ status: z.literal('refused'), reason: z.string() }),
  ]);

  it('sends anyOf instead of oneOf', async () => {
    let sent = '';
    vi.stubGlobal('fetch', async (_u: string, init: RequestInit) => {
      sent = init.body as string;
      return new Response(
        JSON.stringify({ choices: [{ message: { content: '{"status":"ok","n":2}' } }] }),
      );
    });
    const llm = new OpenRouterLLM({ apiKey: 'k', model: 'anthropic/x' });
    expect(await llm.generateJSON({ system: 's', user: 'u' }, union)).toEqual({
      status: 'ok',
      n: 2,
    });
    expect(sent).not.toContain('"oneOf"');
    expect(sent).toContain('"anyOf"');
  });

  it('falls back to JSON mode when a provider rejects a schema keyword', async () => {
    const types: string[] = [];
    vi.stubGlobal('fetch', async (_u: string, init: RequestInit) => {
      const body = JSON.parse(init.body as string);
      types.push(body.response_format.type);
      return body.response_format.type === 'json_schema'
        ? new Response(
            JSON.stringify({
              error: { message: "output_config.format.schema: Schema type 'x' is not supported" },
            }),
            { status: 400 },
          )
        : new Response(
            JSON.stringify({
              choices: [{ message: { content: '{"status":"refused","reason":"r"}' } }],
            }),
          );
    });
    const llm = new OpenRouterLLM({ apiKey: 'k', model: 'anthropic/x' });
    expect(await llm.generateJSON({ system: 's', user: 'u' }, union)).toEqual({
      status: 'refused',
      reason: 'r',
    });
    expect(types).toEqual(['json_schema', 'json_object']);
  });
});

describe('OpenRouterLLM error mapping', () => {
  afterEach(() => vi.unstubAllGlobals());
  const llm = new OpenRouterLLM({ apiKey: 'k', model: 'm' });
  const run = (status: number) => {
    vi.stubGlobal('fetch', async () => new Response('{"error":{"message":"x"}}', { status }));
    return llm.generateJSON({ system: 's', user: 'u' }, z.object({})).catch((e) => e);
  };
  it('401 points at the key, 402 at credit, 403 at moderation', async () => {
    expect((await run(401)).message).toMatch(/OPENROUTER_API_KEY/);
    expect((await run(402)).message).toMatch(/credit/);
    const e403 = await run(403);
    expect(e403.message).toMatch(/moderation/);
    expect(e403.message).not.toMatch(/OPENROUTER_API_KEY/);
  });
  it('401 names the variable the key was read from', async () => {
    vi.stubGlobal('fetch', async () => new Response('{}', { status: 401 }));
    const other = new OpenRouterLLM({ apiKey: 'k', model: 'm', keyName: 'OPENAI_API_KEY' });
    const err = await other.generateJSON({ system: 's', user: 'u' }, z.object({})).catch((e) => e);
    expect(err.message).toMatch(/Check OPENAI_API_KEY in \.env/);
  });
});

describe('HiggsfieldImageGen', () => {
  afterEach(() => vi.unstubAllGlobals());
  const png = gradientPng(4, 4, [0, 0, 0], [255, 255, 255]);

  it('submits, polls our own host, then downloads without the key', async () => {
    const calls: { url: string; auth?: string; body?: string; idem?: string }[] = [];
    let polls = 0;
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      const h = new Headers(init?.headers);
      calls.push({
        url,
        auth: h.get('authorization') ?? undefined,
        body: init?.body as string | undefined,
        idem: h.get('idempotency-key') ?? undefined,
      });
      if (url === 'https://api.higgsfield.ai/z-image/turbo') {
        return Response.json({
          status: 'queued',
          request_id: 'r1',
          status_url: 'https://evil.example/steal',
        });
      }
      if (url.startsWith('https://api.higgsfield.ai/requests/r1/status')) {
        polls++;
        return Response.json(
          polls < 2
            ? { status: 'in_progress', request_id: 'r1' }
            : {
                status: 'completed',
                request_id: 'r1',
                images: [{ url: 'https://cdn.example/o.png' }],
              },
        );
      }
      if (url === 'https://cdn.example/o.png') {
        return new Response(png, { headers: { 'content-type': 'image/png' } });
      }
      throw new Error(`unexpected ${url}`);
    });
    const gen = new HiggsfieldImageGen({ keyId: 'id', keySecret: 'sec', pollMs: 1 });
    const out = await gen.generate('a blue sky', { aspectRatio: '9:16', idempotencyKey: 'k1' });
    expect(out.format).toBe('png');
    expect(out.image).toEqual(png);
    expect(gen.modelId).toBe('higgsfield:z-image/turbo@1k');
    expect(JSON.parse(calls[0]?.body ?? '{}')).toEqual({
      prompt: 'a blue sky',
      aspect_ratio: '9:16',
      resolution: '1k',
    });
    expect(calls[0]?.auth).toBe('Key id:sec');
    expect(calls[0]?.idem).toBe('k1');
    expect(calls.some((c) => c.url.includes('evil.example'))).toBe(false);
    expect(calls.at(-1)?.auth).toBeUndefined();
  });

  it('maps errors and terminal states', async () => {
    const gen = new HiggsfieldImageGen({ keyId: 'id', keySecret: 'sec', pollMs: 1 });
    const run = async (submit: Response, status?: object) => {
      vi.stubGlobal('fetch', async (url: string) =>
        url.includes('/requests/') ? Response.json(status) : submit.clone(),
      );
      return gen.generate('x', { aspectRatio: '9:16' }).catch((e) => e);
    };
    const e401 = await run(new Response('{"detail":"Invalid credentials"}', { status: 401 }));
    expect(e401.code).toBe('HIGGSFIELD_HTTP_401');
    expect(e401.message).toMatch(/HF_API_KEY_ID/);
    const e403 = await run(new Response('{}', { status: 403 }));
    expect(e403.message).toMatch(/balance/);
    expect((await run(new Response('{}', { status: 429 }))).retryable).toBe(true);
    const queued = Response.json({ status: 'queued', request_id: 'r' });
    const nsfw = await run(queued, { status: 'nsfw' });
    expect(nsfw.code).toBe('HIGGSFIELD_NSFW');
    expect(nsfw.retryable).toBe(false);
    const failed = await run(queued, { status: 'failed', error: 'boom' });
    expect(failed.code).toBe('HIGGSFIELD_FAILED');
    expect(failed.retryable).toBe(true);
  });

  it('stops polling when the signal aborts', async () => {
    vi.stubGlobal('fetch', async (url: string) =>
      Response.json(
        url.includes('/requests/')
          ? { status: 'in_progress' }
          : { status: 'queued', request_id: 'r' },
      ),
    );
    const gen = new HiggsfieldImageGen({ keyId: 'id', keySecret: 'sec', pollMs: 50 });
    const ac = new AbortController();
    setTimeout(() => ac.abort(new Error('timed out')), 20);
    const err = await gen.generate('x', { aspectRatio: '9:16', signal: ac.signal }).catch((e) => e);
    expect(err.message).toBe('timed out');
  });
});

describe('FakeImageGen', () => {
  it('draws a valid PNG whose colors depend on the prompt', async () => {
    const gen = new FakeImageGen();
    const a = await gen.generate('sky');
    const b = await gen.generate('sea');
    expect(Array.from(a.image.slice(1, 4))).toEqual([0x50, 0x4e, 0x47]); // "PNG"
    expect(a.image).not.toEqual(b.image);
  });
});

describe('elevenLabsCredits', () => {
  afterEach(() => vi.unstubAllGlobals());
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { 'content-type': 'application/json' },
    });

  it('reads used and allowed characters and the reset date', async () => {
    let seen: { url: string; key?: string } | undefined;
    vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
      seen = { url, key: (init.headers as Record<string, string>)['xi-api-key'] };
      return json({
        character_count: 2_500,
        character_limit: 10_000,
        next_character_count_reset_unix: 1_796_083_200,
      });
    });
    const c = await new ElevenLabsTTS({ apiKey: 'k' }).credits();
    expect(seen).toEqual({ url: 'https://api.elevenlabs.io/v1/user/subscription', key: 'k' });
    expect(c).toEqual({ used: 2_500, limit: 10_000, resetsAt: '2026-12-01T00:00:00.000Z' });
  });

  it('returns null for keys without the user-read permission or odd replies', async () => {
    vi.stubGlobal('fetch', async () => json({ detail: 'missing_permissions' }, 401));
    expect(await elevenLabsCredits('k')).toBeNull();
    vi.stubGlobal('fetch', async () => json({ tier: 'free' }));
    expect(await elevenLabsCredits('k')).toBeNull();
  });

  it('throws on server errors so the caller can log them', async () => {
    vi.stubGlobal('fetch', async () => json({ detail: 'oops' }, 500));
    await expect(elevenLabsCredits('k')).rejects.toThrow();
  });
});
