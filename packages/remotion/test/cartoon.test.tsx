import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ART, type ArtName } from '../src/cartoon/art';
import { CARTOON_STATEMENT_TYPES, DRIFT, drift, SKIES } from '../src/cartoon/Cartoon';
import { pickArt, pickArts } from '../src/cartoon/pick';
import { getTemplate } from '../src/templates';

const scene = (visual: Record<string, unknown>, narration?: string) => ({
  visual: { type: 'big_statement', ...visual } as never,
  ...(narration ? { narration } : {}),
});

describe('pickArts', () => {
  it('never shows the same illustration twice in a row when there is another match', () => {
    const scenes = [
      scene({ text: ['Compound interest'] }),
      scene({ text: ['Interest grows', 'every year'] }),
      scene({ text: ['Interest'] }),
      { visual: { type: 'bullet_list', items: [] } as never },
      scene({ text: ['More interest'] }),
    ];
    const arts = pickArts(scenes, (s) => s.visual.type !== 'bullet_list');
    expect(arts[0]).toBe('percent');
    expect(arts[1]).not.toBe(arts[0]); // its next match (calendar for "year")
    expect(arts[2]).not.toBe(arts[1]); // only "percent" fits, which differs from arts[1]
    expect(arts[3]).toBeNull(); // shows no illustration, so it doesn't count
    expect(arts[4]).not.toBe(arts[2]); // falls back to the sparkle rather than repeat
    for (let i = 1; i < arts.length; i++) {
      if (arts[i] && arts[i - 1]) expect(arts[i]).not.toBe(arts[i - 1]);
    }
  });
});

describe('pickArt', () => {
  it('prefers the icon the planner chose', () => {
    expect(pickArt(scene({ icons: ['piggy-bank'], text: ['Interest rates'] }))).toBe('piggy');
    expect(pickArt(scene({ items: [{ label: 'Light', icon: 'sun' }] }))).toBe('sun');
  });

  it('reads English and Roman Hinglish words', () => {
    expect(pickArt(scene({ text: ['Compound interest kya hai?'] }))).toBe('percent');
    expect(pickArt(scene({ text: ['Aapka paisa'] }))).toBe('coins');
    expect(pickArt(scene({ text: ['Har saal'] }))).toBe('calendar');
    expect(pickArt(scene({ text: ['How photosynthesis works'] }))).toBe('plant');
    expect(pickArt(scene({ text: ['Save every month'] }))).toBe('piggy');
    expect(pickArt(scene({ text: ['Hello'] }, 'Rain falls as water'))).toBe('drop');
  });

  it('falls back to the generic sparkle', () => {
    expect(pickArt(scene({ text: ['Follow for more'] }))).toBe('sparkle');
    expect(pickArt(scene({ icons: ['unknown-icon'] }))).toBe('sparkle');
  });
});

describe('flat cartoon art', () => {
  it('draws every illustration at every stage of its motion', () => {
    for (const name of Object.keys(ART) as ArtName[]) {
      for (const f of [0, 5, 30, 300]) {
        const svg = renderToStaticMarkup(<svg aria-hidden="true">{ART[name](f)}</svg>);
        expect(svg, `${name} at ${f}`).toMatch(/<(path|circle|rect|ellipse)/);
        expect(svg, `${name} at ${f}`).not.toContain('NaN');
      }
    }
    expect(Object.keys(ART).length).toBeGreaterThanOrEqual(12);
  });

  it('drifts far layers less than near ones, centred on the middle of the scene', () => {
    expect(drift(0, 100, 60)).toBe(-30);
    expect(drift(50, 100, 60)).toBe(0);
    expect(drift(100, 100, 60, -1)).toBe(-30);
    expect(drift(500, 100, 60)).toBe(30);
    expect(DRIFT.far).toBeLessThan(DRIFT.near);
    expect(SKIES.length).toBeGreaterThan(1);
  });

  it('is a template with the cartoon scenery and the big-illustration layout', () => {
    const t = getTemplate('flat-cartoon');
    expect(t.id).toBe('flat-cartoon');
    expect(t.cartoon).toBe(true);
    expect(getTemplate('clean-light').cartoon).toBeFalsy();
    expect(CARTOON_STATEMENT_TYPES.has('title_card')).toBe(true);
    expect(CARTOON_STATEMENT_TYPES.has('bullet_list')).toBe(false);
  });
});
