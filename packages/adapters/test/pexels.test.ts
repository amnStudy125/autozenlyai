import { describe, expect, it } from 'vitest';
import { isPexelsImageUrl, PexelsStock } from '../src/pexels';

function fakeFetch(photos: unknown[], calls: { url: string; auth?: string }[] = []) {
  return (async (input: string | URL, init?: RequestInit) => {
    const url = String(input);
    calls.push({ url, auth: (init?.headers as Record<string, string> | undefined)?.Authorization });
    if (url.startsWith('https://api.pexels.com/')) {
      return new Response(JSON.stringify({ photos }), { status: 200 });
    }
    return new Response(new Uint8Array([0xff, 0xd8, 0xff, 1, 2, 3]), {
      status: 200,
      headers: { 'content-type': 'image/jpeg' },
    });
  }) as typeof fetch;
}

const photo = (id: number, w: number, h: number) => ({
  id,
  url: `https://www.pexels.com/photo/${id}/`,
  photographer: `Person ${id}`,
  photographer_url: `https://www.pexels.com/@p${id}`,
  width: w,
  height: h,
  src: { portrait: `https://images.pexels.com/${id}-portrait.jpg` },
});

describe('PexelsStock', () => {
  it('searches portrait photos with the key, takes the first tall one and returns its credit', async () => {
    const calls: { url: string; auth?: string }[] = [];
    const stock = new PexelsStock({
      apiKey: 'test-key',
      fetchFn: fakeFetch([photo(1, 1600, 900), photo(2, 900, 1600)], calls),
    });
    expect(stock.kind).toBe('stock');
    const out = await stock.generate('silk road camels', { aspectRatio: '9:16' });
    expect(calls[0]?.url).toContain('query=silk+road+camels');
    expect(calls[0]?.url).toContain('orientation=portrait');
    expect(calls[0]?.auth).toBe('test-key');
    expect(calls[1]?.url).toBe('https://images.pexels.com/2-portrait.jpg');
    expect(out.format).toBe('jpg');
    expect(out.credit).toEqual({
      source: 'Pexels',
      photographer: 'Person 2',
      photographerUrl: 'https://www.pexels.com/@p2',
      url: 'https://www.pexels.com/photo/2/',
    });
  });

  it('fails clearly when nothing matches or the key is refused', async () => {
    const none = new PexelsStock({ apiKey: 'k', fetchFn: fakeFetch([]) });
    await expect(none.generate('zzz', { aspectRatio: '9:16' })).rejects.toMatchObject({
      code: 'PEXELS_NO_RESULTS',
    });
    const refused = new PexelsStock({
      apiKey: 'bad',
      fetchFn: (async () => new Response('nope', { status: 401 })) as typeof fetch,
    });
    await expect(refused.generate('tea', { aspectRatio: '9:16' })).rejects.toMatchObject({
      code: 'PEXELS_HTTP_401',
    });
  });

  it('only downloads https files from images.pexels.com, up to 15 MB', async () => {
    const off = { ...photo(3, 900, 1600), src: { portrait: 'http://evil.test/x.jpg' } };
    const bad = new PexelsStock({ apiKey: 'k', fetchFn: fakeFetch([off]) });
    await expect(bad.generate('tea', { aspectRatio: '9:16' })).rejects.toMatchObject({
      code: 'PEXELS_BAD_URL',
    });
    const huge = (async (input: string | URL) =>
      String(input).startsWith('https://api.pexels.com/')
        ? new Response(JSON.stringify({ photos: [photo(4, 900, 1600)] }), { status: 200 })
        : new Response('x', {
            status: 200,
            headers: { 'content-length': String(16 * 1024 * 1024) },
          })) as typeof fetch;
    const big = new PexelsStock({ apiKey: 'k', fetchFn: huge });
    await expect(big.generate('tea', { aspectRatio: '9:16' })).rejects.toMatchObject({
      code: 'PEXELS_TOO_BIG',
    });
    expect(isPexelsImageUrl('https://images.pexels.com/a.jpg')).toBe(true);
    expect(isPexelsImageUrl('https://images.pexels.com.evil.test/a.jpg')).toBe(false);
  });
});
