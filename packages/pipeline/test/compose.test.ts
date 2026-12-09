import type { SceneTiming, Storyboard } from '@autozenly/core';
import { describe, expect, it } from 'vitest';
import { captionLines, compose } from '../src/compose';
import { DEFAULT_SETTINGS } from '../src/project';

const words = (text: string, msPerWord = 400) =>
  text.split(' ').map((t, i) => ({ text: t, startMs: i * msPerWord, endMs: (i + 1) * msPerWord }));

function sb(): Storyboard {
  const mk = (
    id: string,
    role: 'hook' | 'body' | 'closing',
    narration: string,
    visual: object,
  ) => ({
    id,
    role,
    narration,
    visual,
    emphasis: [] as string[],
    estDurationSec: 2,
  });
  return {
    title: 't',
    settings: DEFAULT_SETTINGS,
    captionOverrides: [{ sceneId: 's2', wordIndex: 0, text: 'Air!' }],
    scenes: [
      mk('s1', 'hook', 'Why is the sky blue?', { type: 'title_card', text: ['Why?'] }),
      mk('s2', 'body', 'Air scatters blue light', {
        type: 'bullet_list',
        items: [{ label: 'Air', cue: 'air' }, { label: 'Blue', cue: 'blue' }, { label: 'No cue' }],
      }),
      mk('s3', 'body', 'a b c', { type: 'big_statement', text: ['x'] }),
      mk('s4', 'body', 'a b c', { type: 'big_statement', text: ['x'] }),
      mk('s5', 'closing', 'Bye now', { type: 'closing_cta', text: ['Bye'] }),
    ],
  } as Storyboard;
}

function timings(s: Storyboard): Map<string, SceneTiming> {
  return new Map(
    s.scenes.map((sc) => {
      const ws = words(sc.narration);
      return [
        sc.id,
        { sceneId: sc.id, audioKey: `audio/${sc.id}.wav`, durationMs: ws.length * 400, words: ws },
      ];
    }),
  );
}

describe('compose', () => {
  it('turns the mascot on for Flat Cartoon, or when asked, and leaves it off otherwise', () => {
    const with_ = (extra: Partial<Storyboard['settings']>) => {
      const s = sb();
      s.settings = { ...s.settings, ...extra };
      return compose(s, timings(s)).mascot;
    };
    expect(with_({ templateId: 'flat-cartoon' })).toBe(true);
    expect(with_({ templateId: 'flat-cartoon', mascot: false })).toBeUndefined();
    expect(with_({ templateId: 'clean-light' })).toBeUndefined();
    expect(with_({ templateId: 'clean-light', mascot: true })).toBe(true);
  });

  it('lays scenes end to end with a 300 ms tail', () => {
    const ri = compose(sb(), timings(sb()));
    expect(ri.scenes[0]).toMatchObject({ fromFrame: 0, durationFrames: 69 }); // (2000+300)·30/1000
    expect(ri.scenes[1]?.fromFrame).toBe(69);
    expect(ri.totalFrames).toBe(ri.scenes.reduce((n, s) => n + s.durationFrames, 0));
  });

  it('puts cues on the spoken word and staggers items without one', () => {
    const ri = compose(sb(), timings(sb()));
    const s2 = ri.scenes[1];
    expect(s2?.cues[0]).toEqual({ itemIndex: 0, frame: 69 }); // "Air" at 0 ms
    expect(s2?.cues[1]).toEqual({ itemIndex: 1, frame: 69 + 24 }); // "blue" at 800 ms
    expect(s2?.cues[2]).toEqual({ itemIndex: 2, frame: 69 + 18 }); // stagger 6 × 3
  });

  it('fires a cue on part of a hyphenated word', () => {
    const s = sb();
    const scene = s.scenes[1] as Storyboard['scenes'][number];
    scene.narration = 'Meet the new AI-powered tools';
    scene.visual = {
      type: 'bullet_list',
      items: [
        { label: 'Powered', cue: 'powered' },
        { label: 'Tools', cue: 'tools' },
      ],
    };
    const ri = compose(s, timings(s));
    expect(ri.scenes[1]?.cues[1]).toEqual({ itemIndex: 1, frame: 69 + 48 }); // "tools" at 1600 ms
  });

  it('shows the first item right away even when its cue word comes late', () => {
    const s = sb();
    const scene = s.scenes[1] as Storyboard['scenes'][number];
    scene.narration = 'Meet the new AI-powered tools';
    scene.visual = {
      type: 'bullet_list',
      items: [
        { label: 'Powered', cue: 'powered' },
        { label: 'Tools', cue: 'tools' },
      ],
    };
    const ri = compose(s, timings(s));
    expect(ri.scenes[1]?.cues[0]).toEqual({ itemIndex: 0, frame: 69 + 6 });
  });

  it('cues a comparison left column, then the right, on their spoken words', () => {
    const s = sb();
    const scene = s.scenes[1] as Storyboard['scenes'][number];
    scene.narration = 'Myths say cold but facts say heat';
    scene.visual = {
      type: 'comparison',
      text: ['Myth', 'Fact'],
      left: [{ label: 'Cold', cue: 'cold' }],
      right: [{ label: 'Heat', cue: 'heat' }],
    };
    const ri = compose(s, timings(s));
    expect(ri.scenes[1]?.cues).toEqual([
      { itemIndex: 0, frame: 69 + 6 }, // first item shows right away
      { itemIndex: 1, frame: 69 + 72 }, // "heat" is word 7, at 2400 ms
    ]);
  });

  it('applies caption overrides without changing timing', () => {
    const ri = compose(sb(), timings(sb()));
    const line = ri.captions.find((c) => c.fromFrame === 69);
    expect(line?.words[0]?.text).toBe('Air!');
  });

  it('skips captions when they are turned off', () => {
    const s = sb();
    s.settings = { ...s.settings, captions: false };
    expect(compose(s, timings(s)).captions).toEqual([]);
  });
});

describe('captionLines', () => {
  it('breaks at 4 words, 18 characters, or punctuation', () => {
    const lines = captionLines(words('one two three four five six. seven extraordinarily long'));
    expect(lines.map((l) => l.map((w) => w.text).join(' '))).toEqual([
      'one two three four',
      'five six.',
      'seven',
      'extraordinarily',
      'long',
    ]);
  });
});
