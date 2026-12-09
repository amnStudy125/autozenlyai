import { describe, expect, it } from 'vitest';
import { capError, crossSiteError, estimateRun, estimateText, liveStatus } from '../lib/live';

const sb = {
  title: 'T',
  settings: {} as never,
  scenes: [
    { narration: 'a'.repeat(400), estDurationSec: 10 },
    { narration: 'b'.repeat(500), estDurationSec: 12 },
  ],
} as never;

const KEYS = { ELEVENLABS_API_KEY: 'x', DEEPGRAM_API_KEY: 'y' };

describe('liveStatus', () => {
  it('is offline unless AUTOZENLY_LIVE=1 and the voice and timing keys are set', () => {
    expect(liveStatus({}).live).toBe(false);
    expect(liveStatus({ AUTOZENLY_LIVE: '1' }).missing).toEqual([
      'ELEVENLABS_API_KEY',
      'DEEPGRAM_API_KEY',
    ]);
    expect(liveStatus({ AUTOZENLY_LIVE: '1', ELEVENLABS_API_KEY: 'x' }).live).toBe(false);
    expect(liveStatus({ ...KEYS }).live).toBe(false);
    expect(liveStatus({ AUTOZENLY_LIVE: '1', ...KEYS }).live).toBe(true);
  });

  it('reports services without exposing key values', () => {
    const s = liveStatus({
      AUTOZENLY_LIVE: '1',
      ELEVENLABS_API_KEY: 'secret-1',
      DEEPGRAM_API_KEY: 'secret-2',
      HF_API_KEY_ID: 'id',
      HF_API_KEY_SECRET: 'secret-3',
    });
    expect(s.services).toEqual({ voice: true, timing: true, pictures: true });
    expect(JSON.stringify(s)).not.toMatch(/secret/);
  });

  it('turns pictures off with IMAGE_PROVIDER=none or a missing half of the Higgsfield keys', () => {
    expect(
      liveStatus({ HF_API_KEY_ID: 'i', HF_API_KEY_SECRET: 's', IMAGE_PROVIDER: 'none' }).services
        .pictures,
    ).toBe(false);
    expect(liveStatus({ HF_API_KEY_ID: 'i' }).services.pictures).toBe(false);
  });

  it('reads the per-video cap, defaulting to 1500', () => {
    expect(liveStatus({}).maxVoiceChars).toBe(1500);
    expect(liveStatus({ AUTOZENLY_MAX_VOICE_CHARS: '800' }).maxVoiceChars).toBe(800);
    expect(liveStatus({ AUTOZENLY_MAX_VOICE_CHARS: 'abc' }).maxVoiceChars).toBe(1500);
  });
});

describe('estimateRun and capError', () => {
  it('counts characters and halves credits on Flash models', () => {
    const flash = liveStatus({ AUTOZENLY_LIVE: '1', ...KEYS });
    expect(estimateRun(sb, flash)).toEqual({
      voiceChars: 900,
      voiceCredits: 450,
      timingSeconds: 22,
      pictures: 0,
    });
    const v2 = liveStatus({
      AUTOZENLY_LIVE: '1',
      ELEVENLABS_API_KEY: 'x',
      ELEVENLABS_MODEL: 'eleven_multilingual_v2',
    });
    expect(estimateRun(sb, v2).voiceCredits).toBe(900);
  });

  it('blocks a live run over the cap, never an offline one', () => {
    const tight = liveStatus({
      AUTOZENLY_LIVE: '1',
      ...KEYS,
      AUTOZENLY_MAX_VOICE_CHARS: '500',
    });
    expect(capError(estimateRun(sb, tight), tight)).toMatch(/over the live limit of 500/);
    const offline = liveStatus({ AUTOZENLY_MAX_VOICE_CHARS: '500' });
    expect(capError(estimateRun(sb, offline), offline)).toBeNull();
  });
});

describe('estimateText', () => {
  it('uses the server estimate and flags runs over the cap', () => {
    const s = liveStatus({
      AUTOZENLY_LIVE: '1',
      ...KEYS,
      AUTOZENLY_MAX_VOICE_CHARS: '500',
      AUTOZENLY_VOICE_PROVIDER: 'elevenlabs',
    });
    const text = estimateText(estimateRun(sb, s), s);
    expect(text).toContain('about 450 ElevenLabs credits (900 characters)');
    expect(text).toContain('Over the 500-character limit.');
  });

  it('names the free Kokoro voice instead of ElevenLabs credits when Kokoro speaks', () => {
    const s = liveStatus({ AUTOZENLY_LIVE: '1', ...KEYS });
    expect(s.voiceProvider).toBe('kokoro');
    const text = estimateText(estimateRun(sb, s), s);
    expect(text).toContain('the free Kokoro voice, no voice credits (900 characters)');
    expect(text).not.toContain('ElevenLabs');
    // Hosted runs go to the cloud worker, which still uses ElevenLabs.
    expect(liveStatus({ VERCEL: '1' }).voiceProvider).toBe('elevenlabs');
    expect(liveStatus({ AUTOZENLY_RUNNER: 'worker' }).voiceProvider).toBe('elevenlabs');
    expect(liveStatus({ VERCEL: '1', AUTOZENLY_VOICE_PROVIDER: 'kokoro' }).voiceProvider).toBe(
      'kokoro',
    );
  });
});

describe('crossSiteError', () => {
  const h = (o: Record<string, string>) => new Headers(o);
  const json = { 'content-type': 'application/json' };
  it('allows JSON from the app itself or from tools with no Origin', () => {
    expect(crossSiteError(h(json))).toBeNull();
    expect(crossSiteError(h({ ...json, origin: 'http://localhost:3000' }))).toBeNull();
    expect(
      crossSiteError(
        h({ ...json, origin: 'http://127.0.0.1:3000', 'sec-fetch-site': 'same-origin' }),
      ),
    ).toBeNull();
  });
  it('allows the deployed site calling its own API', () => {
    const site = { ...json, host: 'autozenlyai.vercel.app', 'sec-fetch-site': 'same-origin' };
    expect(crossSiteError(h({ ...site, origin: 'https://autozenlyai.vercel.app' }))).toBeNull();
    expect(
      crossSiteError(
        h({ ...json, host: 'WWW.AutoZenlyAI.com', origin: 'https://www.autozenlyai.com' }),
      ),
    ).toBeNull();
  });
  it('refuses another site even when it calls the deployed API', () => {
    const site = { ...json, host: 'autozenlyai.vercel.app' };
    expect(crossSiteError(h({ ...site, origin: 'https://evil.example' }))).toMatch(/other sites/);
    expect(
      crossSiteError(h({ ...site, origin: 'https://autozenlyai.vercel.app.evil.example' })),
    ).toMatch(/other sites/);
    expect(crossSiteError(h({ ...site, origin: 'http://autozenlyai.vercel.app:8080' }))).toMatch(
      /other sites/,
    );
    expect(crossSiteError(h({ ...site, origin: 'null' }))).toMatch(/other sites/);
    expect(crossSiteError(h({ ...json, origin: 'https://autozenlyai.vercel.app' }))).toMatch(
      /other sites/,
    );
  });
  it('refuses text/plain, foreign origins and cross-site fetches', () => {
    expect(crossSiteError(h({ 'content-type': 'text/plain' }))).toMatch(/application\/json/);
    expect(crossSiteError(h({ ...json, origin: 'https://evil.example' }))).toMatch(/other sites/);
    expect(crossSiteError(h({ ...json, 'sec-fetch-site': 'cross-site' }))).toMatch(/other sites/);
  });
});
