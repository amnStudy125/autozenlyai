import { describe, expect, it } from 'vitest';
import {
  crossfadeGain,
  DUCK_ATTACK_FRAMES,
  DUCK_RELEASE_FRAMES,
  dbToGain,
  duckAmount,
  MUSIC_CROSSFADE_FRAMES,
  type MusicBed,
  musicPlays,
  musicVolume,
  speechRanges,
} from '../src/music';

const bed = (speech: MusicBed['speech']): MusicBed => ({
  trackKey: 'audio/m.wav',
  gainDb: -10,
  duckDb: -8,
  fadeInFrames: 15,
  fadeOutFrames: 45,
  speech,
});

describe('speechRanges', () => {
  it('joins short pauses and keeps long ones', () => {
    expect(
      speechRanges([
        { from: 40, to: 60 },
        { from: 0, to: 10 },
        { from: 15, to: 25 },
        { from: 100, to: 120 },
      ]),
    ).toEqual([
      { from: 0, to: 60 },
      { from: 100, to: 120 },
    ]);
  });

  it('drops empty spans and does not change its input', () => {
    const input = [
      { from: 5, to: 5 },
      { from: 0, to: 3 },
    ];
    expect(speechRanges(input)).toEqual([{ from: 0, to: 3 }]);
    expect(input[1]).toEqual({ from: 0, to: 3 });
  });
});

describe('duckAmount', () => {
  const speech = [{ from: 100, to: 200 }];
  it('is fully ducked inside speech and free well away from it', () => {
    expect(duckAmount(150, speech)).toBe(1);
    expect(duckAmount(0, speech)).toBe(0);
    expect(duckAmount(400, speech)).toBe(0);
  });
  it('ramps down before speech and back up after it', () => {
    expect(duckAmount(100 - DUCK_ATTACK_FRAMES / 2, speech)).toBeCloseTo(0.5);
    expect(duckAmount(200 + DUCK_RELEASE_FRAMES / 3, speech)).toBeCloseTo(2 / 3);
    expect(duckAmount(200 + DUCK_RELEASE_FRAMES, speech)).toBe(0);
  });
});

describe('musicVolume', () => {
  const total = 600;
  const b = bed([{ from: 100, to: 300 }]);

  it('fades in from silence and out to silence', () => {
    expect(musicVolume(0, b, total)).toBe(0);
    expect(musicVolume(-1, b, total)).toBe(0);
    expect(musicVolume(total, b, total)).toBe(0);
    expect(musicVolume(7, b, total)).toBeLessThan(musicVolume(15, b, total));
    expect(musicVolume(total - 1, b, total)).toBeLessThan(musicVolume(total - 45, b, total));
  });

  it('plays at the bed level between speech and drops by the duck amount under it', () => {
    expect(musicVolume(50, b, total)).toBeCloseTo(dbToGain(-10));
    expect(musicVolume(200, b, total)).toBeCloseTo(dbToGain(-18));
  });

  it('never goes above the bed level', () => {
    for (let f = 0; f < total; f++) {
      expect(musicVolume(f, b, total)).toBeLessThanOrEqual(dbToGain(-10) + 1e-12);
    }
  });
});

describe('musicPlays and crossfadeGain', () => {
  it('plays a long enough track once', () => {
    expect(musicPlays(900, 900)).toEqual([0]);
    expect(musicPlays(0, 900)).toEqual([0]);
  });

  it('repeats a short track with overlapping plays that cover the video', () => {
    const plays = musicPlays(300, 1000);
    expect(plays).toEqual([0, 270, 540, 810]);
    expect((plays.at(-1) as number) + 300).toBeGreaterThanOrEqual(1000);
  });

  it('keeps total power steady through the overlap', () => {
    const track = 300;
    for (let f = 0; f < MUSIC_CROSSFADE_FRAMES; f++) {
      const out = crossfadeGain(track - MUSIC_CROSSFADE_FRAMES + f, track, {
        fadeIn: false,
        fadeOut: true,
      });
      const inn = crossfadeGain(f, track, { fadeIn: true, fadeOut: false });
      expect(out ** 2 + inn ** 2).toBeCloseTo(1, 5);
    }
    expect(crossfadeGain(150, track, { fadeIn: true, fadeOut: true })).toBe(1);
  });

  it('handles very short tracks without stalling', () => {
    const plays = musicPlays(10, 100);
    expect(plays.length).toBeGreaterThan(5);
    expect(crossfadeGain(0, 1, { fadeIn: true, fadeOut: true })).toBe(1);
  });
});
