import { describe, expect, it } from 'vitest';
import {
  fitsTargetLength,
  narrationTokens,
  revealItems,
  Scene,
  Storyboard,
} from '../src/storyboard';
import { scene, scenes, storyboard } from './fixtures';

describe('Storyboard', () => {
  it('accepts a valid storyboard and fills defaults', () => {
    const sb = Storyboard.parse(storyboard());
    expect(sb.scenes).toHaveLength(5);
    expect(sb.captionOverrides).toEqual([]);
    expect(sb.scenes[0]?.emphasis).toEqual([]);
  });

  it('rejects fewer than 5 scenes', () => {
    const res = Storyboard.safeParse(storyboard({ scenes: [scene('s1')] }));
    expect(res.success).toBe(false);
  });

  it('rejects duplicate scene ids', () => {
    const res = Storyboard.safeParse(
      storyboard({ scenes: scenes(['s1', 's1', 's3', 's4', 's5']) }),
    );
    expect(res.success).toBe(false);
    expect(res.error?.issues.some((i) => i.message.includes('duplicate scene id'))).toBe(true);
  });

  it('checks the length against the target within 15%', () => {
    expect(fitsTargetLength(Storyboard.parse(storyboard()))).toBe(true); // 5 × 12 = 60
    const short = storyboard({
      scenes: scenes(undefined, { estDurationSec: 5 }),
    });
    expect(fitsTargetLength(Storyboard.parse(short))).toBe(false);
  });
});

describe('Scene rules', () => {
  it('requires 2–5 items for bullet_list', () => {
    const one = scene('s1', { visual: { type: 'bullet_list', items: [{ label: 'Only one' }] } });
    expect(Scene.safeParse(one).success).toBe(false);
    const two = scene('s1', {
      visual: { type: 'bullet_list', items: [{ label: 'A' }, { label: 'B' }] },
    });
    expect(Scene.safeParse(two).success).toBe(true);
  });

  it('requires left and right for comparison', () => {
    const res = Scene.safeParse(
      scene('s1', { visual: { type: 'comparison', left: [{ label: 'Saving' }] } }),
    );
    expect(res.success).toBe(false);
  });

  it('requires every cue to appear in the narration', () => {
    const ok = scene('s1', {
      narration: 'Air scatters blue light the most.',
      visual: {
        type: 'bullet_list',
        items: [
          { label: 'Air', cue: 'air' },
          { label: 'Blue', cue: 'Blue!' },
        ],
      },
    });
    expect(Scene.safeParse(ok).success).toBe(true);

    const bad = scene('s1', {
      narration: 'Air scatters blue light the most.',
      visual: {
        type: 'bullet_list',
        items: [
          { label: 'Air', cue: 'air' },
          { label: 'Red', cue: 'red' },
        ],
      },
    });
    const res = Scene.safeParse(bad);
    expect(res.success).toBe(false);
    expect(res.error?.issues[0]?.path).toEqual(['visual', 'items', 1, 'cue']);
  });
});

describe('more scene rules', () => {
  it('treats curly and straight apostrophes the same in cues', () => {
    const sc = scene('s1', {
      narration: 'It’s simple once you see it.',
      visual: {
        type: 'bullet_list',
        items: [
          { label: 'A', cue: "it's" },
          { label: 'B', cue: 'simple' },
        ],
      },
    });
    expect(Scene.safeParse(sc).success).toBe(true);
  });

  it('finds a cue inside a hyphenated word and rejects empty cues', () => {
    const hyphen = scene('s1', {
      narration: 'AI-powered tools write the script.',
      visual: {
        type: 'bullet_list',
        items: [
          { label: 'AI', cue: 'AI' },
          { label: 'Script', cue: 'script' },
        ],
      },
    });
    expect(Scene.safeParse(hyphen).success).toBe(true);
    const empty = scene('s1', {
      visual: { type: 'bullet_list', items: [{ label: 'A', cue: '' }, { label: 'B' }] },
    });
    expect(Scene.safeParse(empty).success).toBe(false);
  });

  it('rejects text scenes with no text', () => {
    expect(Scene.safeParse(scene('s1', { visual: { type: 'big_statement' } })).success).toBe(false);
    expect(
      Scene.safeParse(scene('s1', { visual: { type: 'title_card', text: [' '] } })).success,
    ).toBe(false);
  });

  it('requires a hook first, a closing last, and overrides that point at real scenes', () => {
    const roles = storyboard({
      scenes: ['s1', 's2', 's3', 's4', 's5'].map((id) => scene(id, { role: 'body' })),
    });
    expect(Storyboard.safeParse(roles).success).toBe(false);
    const bad = storyboard({ captionOverrides: [{ sceneId: 'nope', wordIndex: 0, text: 'x' }] });
    expect(Storyboard.safeParse(bad).error?.issues[0]?.message).toContain('no scene');
  });
});

describe('narrationTokens', () => {
  it('lowercases and strips punctuation', () => {
    expect(narrationTokens('Why is the sky blue? It’s light!')).toEqual([
      'why',
      'is',
      'the',
      'sky',
      'blue',
      "it's",
      'light',
    ]);
  });
});

describe('layout rules for the full component set', () => {
  const items = (n: number, extra: Record<string, unknown> = {}) =>
    Array.from({ length: n }, (_, i) => ({ label: `Item ${i + 1}`, ...extra }));
  const ok = (visual: object) => Scene.safeParse(scene('s1', { visual })).success;

  it('enforces item counts per layout', () => {
    expect(ok({ type: 'numbered_steps', items: items(5) })).toBe(true);
    expect(ok({ type: 'numbered_steps', items: items(6) })).toBe(false);
    expect(ok({ type: 'process_flow', items: items(4) })).toBe(true);
    expect(ok({ type: 'process_flow', items: items(5) })).toBe(false);
    expect(ok({ type: 'timeline', items: items(1) })).toBe(false);
    expect(ok({ type: 'icon_grid', items: items(6) })).toBe(true);
    expect(ok({ type: 'icon_grid', items: items(1) })).toBe(false);
  });

  it('needs number values for bar_chart and exactly one for big_number', () => {
    expect(ok({ type: 'bar_chart', items: items(3, { value: 4 }) })).toBe(true);
    expect(ok({ type: 'bar_chart', items: items(3) })).toBe(false);
    expect(ok({ type: 'bar_chart', items: items(2, { value: -1 }) })).toBe(false);
    expect(ok({ type: 'big_number', items: [{ label: 'of the sky', value: 71 }] })).toBe(true);
    expect(ok({ type: 'big_number', items: items(2, { value: 1 }) })).toBe(false);
    expect(ok({ type: 'big_number', items: [{ label: 'no value' }] })).toBe(false);
    const res = Scene.safeParse(scene('s1', { visual: { type: 'big_number', items: [] } }));
    expect(res.error?.issues[0]?.message).toBe('big_number needs exactly 1 item');
  });

  it('needs a quote line for quote', () => {
    expect(ok({ type: 'quote', text: ['Stay hungry.', 'Someone'] })).toBe(true);
    expect(ok({ type: 'quote' })).toBe(false);
  });

  it('reveals a comparison left column first, then the right', () => {
    const visual = {
      type: 'comparison' as const,
      left: [{ label: 'L1' }, { label: 'L2' }],
      right: [{ label: 'R1' }],
      items: [{ label: 'ignored' }],
    };
    expect(revealItems(visual).map((i) => i.label)).toEqual(['L1', 'L2', 'R1']);
    expect(
      revealItems({ type: 'bullet_list', items: [{ label: 'A' }] }).map((i) => i.label),
    ).toEqual(['A']);
  });

  it('keeps comparison column titles short', () => {
    const cmp = (text: string[]) => ({
      type: 'comparison',
      text,
      left: [{ label: 'A' }],
      right: [{ label: 'B' }],
    });
    expect(ok(cmp(['Renting an apartment', 'Buying a house']))).toBe(true);
    expect(ok(cmp(['Renting a small apartment downtown', 'Buying']))).toBe(false);
  });

  it('checks comparison cues against the narration', () => {
    const bad = scene('s1', {
      narration: 'Myths say one thing, facts say another.',
      visual: {
        type: 'comparison',
        left: [{ label: 'Myth', cue: 'myths' }],
        right: [{ label: 'Fact', cue: 'nope' }],
      },
    });
    expect(Scene.safeParse(bad).success).toBe(false);
  });
});
