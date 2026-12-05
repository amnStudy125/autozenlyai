import { FakeLLM } from '@autozenly/adapters';
import { type Context, Scene, type Visual } from '@autozenly/core';
import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../src/project';
import { ENABLED_VISUALS } from '../src/prompts';
import { plan } from '../src/steps/plan';
import { DESCRIPTION_MAX, mapVisual, type RawVisual } from '../src/visual-map';

type SceneInfo = Parameters<typeof mapVisual>[1];
const body: SceneInfo = {
  role: 'body',
  narration: 'Plants turn sunlight into sugar. That feeds them.',
};
const map = (raw: RawVisual, scene: SceneInfo = body) => mapVisual(raw, scene, ENABLED_VISUALS);

const items = (...labels: string[]) => labels.map((label) => ({ label }));
const valued = (...pairs: [string, number][]) => pairs.map(([label, value]) => ({ label, value }));

/** The mapped visual must pass the full scene rules, so the render never sees a broken scene. */
function valid(visual: Visual, narration = body.narration) {
  const res = Scene.safeParse({
    id: 's2',
    role: 'body',
    narration,
    visual,
    emphasis: [],
    estDurationSec: 4,
  });
  expect(res.success, JSON.stringify(res.error?.issues)).toBe(true);
}

describe('mapVisual', () => {
  it('keeps a visual that already names a component, with its description', () => {
    const out = map({
      type: 'bullet_list',
      description: 'Three points',
      items: items('a', 'b', 'c'),
    });
    expect(out.from).toBeUndefined();
    expect(out.visual).toEqual({
      type: 'bullet_list',
      description: 'Three points',
      items: items('a', 'b', 'c'),
    });
  });

  it.each([
    ['split screen', { left: items('Myth'), right: items('Fact') }, 'comparison'],
    ['Versus', { left: items('Cats'), right: items('Dogs') }, 'comparison'],
    ['steps', { items: items('Mix', 'Bake') }, 'numbered_steps'],
    ['flowchart', { items: items('Rain', 'River', 'Sea') }, 'process_flow'],
    ['chart', { items: valued(['A', 1], ['B', 2]) }, 'bar_chart'],
    ['statistic', { items: valued(['of people', 70]), unit: '%' }, 'big_number'],
    ['Big-Statement', { text: ['Plants eat light'] }, 'big_statement'],
    ['bullet points', { items: items('a', 'b') }, 'bullet_list'],
  ] as const)('maps the free-text type "%s"', (type, rest, expected) => {
    const out = map({ type, ...rest } as RawVisual);
    expect(out.visual.type).toBe(expected);
    expect(out.from).toBe(type);
    valid(out.visual);
  });

  it.each([
    [
      'Myths on the left, facts on the right',
      { left: items('Myth'), right: items('Fact') },
      'comparison',
    ],
    [
      'Key moments from 1900 to today on a timeline',
      { items: valued(['Flight', 1903], ['Moon', 1969]) },
      'timeline',
    ],
    ['How to brew it, step by step', { items: items('Grind', 'Pour', 'Wait') }, 'numbered_steps'],
    [
      'Arrows show how water leads to clouds and rain',
      { items: items('Water', 'Cloud', 'Rain') },
      'process_flow',
    ],
    [
      'A bar for each planet comparing size',
      { items: valued(['Earth', 1], ['Jupiter', 11]) },
      'bar_chart',
    ],
    ['Bars for each planet by size', { items: valued(['Earth', 1], ['Jupiter', 11]) }, 'bar_chart'],
    ['One huge number: 70% of Earth is water', { items: valued(['is water', 70]) }, 'big_number'],
    [
      'A grid of icons for each food group',
      { items: items('Fruit', 'Grain', 'Dairy') },
      'icon_grid',
    ],
  ] as const)('maps the description "%s" when there is no type', (description, rest, expected) => {
    const out = map({ description, ...rest } as RawVisual);
    // "comparing size" also hints at a comparison, but without two columns only a chart fits.
    expect(out.visual.type).toBe(expected);
    expect(out.visual.description).toBe(description);
    expect(out.from).toBe('(no type)');
    valid(out.visual);
  });

  it('falls back to the shape of the data when the words say nothing', () => {
    expect(map({ type: 'fancy thing', items: valued(['a', 3], ['b', 5]) }).visual.type).toBe(
      'bar_chart',
    );
    expect(map({ items: valued(['First', 1969], ['Next', 1972]) }).visual.type).toBe('timeline');
    expect(map({ left: items('x'), right: items('y') }).visual.type).toBe('comparison');
    expect(map({ items: items('x', 'y', 'z') }).visual.type).toBe('bullet_list');
  });

  it('skips a component the data cannot fill and keeps the list', () => {
    // "chart" but no numbers: a bar chart would be empty, so the items become a list.
    const out = map({ type: 'chart', items: items('Roots', 'Stem', 'Leaves') });
    expect(out.visual.type).toBe('bullet_list');
    valid(out.visual);
  });

  it('does not turn a body scene with a list into a single line of text', () => {
    const out = map({ description: 'A key idea in large text', items: items('a', 'b', 'c') });
    expect(out.visual.type).toBe('bullet_list');
  });

  it('ends at big_statement with text from the scene when nothing else fits', () => {
    const out = map({ type: 'animation', description: 'Something swirly' });
    expect(out.visual).toEqual({
      type: 'big_statement',
      description: 'Something swirly',
      text: ['Plants turn sunlight into sugar.'],
    });
    valid(out.visual);
  });

  it('uses the role for the first and last scenes', () => {
    const hook = map(
      { type: 'question', description: 'A big question' },
      { role: 'hook', narration: 'Why do cats purr?' },
    );
    expect(hook.visual).toMatchObject({ type: 'title_card', text: ['Why do cats purr?'] });
    const closing = map(
      { description: 'Thanks for watching', text: ['Follow for more'] },
      { role: 'closing', narration: 'Follow for more.' },
    );
    expect(closing.visual).toMatchObject({ type: 'closing_cta', text: ['Follow for more'] });
  });

  it('never invents a quote from a description', () => {
    const out = map({ description: 'A famous quote about science', text: ['Science is fun'] });
    expect(out.visual.type).toBe('big_statement');
    const real = map({ type: 'quotation', text: ['Stay hungry', 'A speaker'] });
    expect(real.visual.type).toBe('quote');
  });

  it('trims lists to what the layout can show', () => {
    const out = map({ type: 'process', items: items('a', 'b', 'c', 'd', 'e', 'f') });
    expect(out.visual.type).toBe('process_flow');
    expect(out.visual.items).toHaveLength(4);
    valid(out.visual);
  });

  it('shortens long comparison titles and long descriptions', () => {
    const out = map({
      type: 'vs',
      description: `${'word '.repeat(100)}end`,
      text: ['The first column title is long', 'Short'],
      left: items('x'),
      right: items('y'),
    });
    expect(out.visual.text?.[0]?.length).toBeLessThanOrEqual(24);
    expect(out.visual.description?.length).toBeLessThanOrEqual(DESCRIPTION_MAX);
    valid(out.visual);
  });

  it('skips components that are not enabled', () => {
    const out = mapVisual(
      { type: 'chart', items: valued(['a', 1], ['b', 2]) },
      body,
      ENABLED_VISUALS.filter((t) => t !== 'bar_chart'),
    );
    expect(out.visual.type).toBe('bullet_list');
  });
});

describe('plan with free-text visuals', () => {
  it('maps the offline planner\'s "split screen" scene to a comparison and keeps the description', async () => {
    const logs: unknown[] = [];
    const log = { info: (o: unknown) => logs.push(o), warn() {}, error() {} };
    const ctx = { llm: new FakeLLM(), log } as unknown as Context;
    const sb = await plan(ctx, { mode: 'topic', topic: 'Why is the sky blue?' }, DEFAULT_SETTINGS, {
      enabledVisuals: ENABLED_VISUALS,
    });
    const s4 = sb.scenes.find((s) => s.id === 's4');
    expect(s4?.visual.type).toBe('comparison');
    expect(s4?.visual.description).toBe('Two columns side by side: sound on versus sound off');
    expect(logs).toContainEqual(
      expect.objectContaining({ scene: 's4', from: 'split screen', to: 'comparison' }),
    );
  });
});
