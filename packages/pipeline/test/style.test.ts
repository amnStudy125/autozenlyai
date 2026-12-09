import { FakeLLM } from '@autozenly/adapters';
import type { Context, LLM } from '@autozenly/core';
import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../src/project';
import { ENABLED_TEMPLATES, ENABLED_VISUALS, planPrompt } from '../src/prompts';
import { plan } from '../src/steps/plan';
import { resolveStyle, STYLE_GUIDE, styleFromText } from '../src/style';

const silent = { info() {}, warn() {}, error() {} };
const opts = { enabledVisuals: ENABLED_VISUALS };

/** The offline planner, plus a "style" field in its answer. */
function withStyle(style: string): LLM {
  const fake = new FakeLLM();
  return {
    modelId: 'test-llm',
    async generateJSON(prompt, schema) {
      const out = (await fake.generateJSON(prompt, schema)) as Record<string, unknown>;
      return schema.parse({ ...out, style });
    },
  };
}

describe('style choice ("Let AI choose")', () => {
  it('has a guide line for every built style', () => {
    expect(Object.keys(STYLE_GUIDE).sort()).toEqual([...ENABLED_TEMPLATES].sort());
  });

  it('picks a style from the topic by keyword, for free', () => {
    expect(styleFromText('How compound interest grows your savings')).toBe('flat-cartoon');
    expect(styleFromText('Paisa kaise bachaye')).toBe('flat-cartoon');
    expect(styleFromText('How plants turn sunlight into food')).toBe('flat-cartoon');
    expect(styleFromText('The Pythagoras theorem explained')).toBe('chalkboard');
    expect(styleFromText('What is an index fund?')).toBe('bold-dark');
    expect(styleFromText('Why we yawn')).toBe('clean-light');
    expect(styleFromText('The history of the Mughal empire')).toBe('documentary');
    expect(styleFromText('How the Silk Road connected China and Rome')).toBe('documentary');
    expect(styleFromText('The story of the 2008 crash')).toBe('documentary');
    expect(styleFromText('Who was Ada Lovelace?')).toBe('documentary');
  });

  it("uses the planner's pick only when it names a built style", () => {
    expect(resolveStyle('Bold-Dark', 'plants')).toBe('bold-dark');
    expect(resolveStyle('neon-glow', 'plants')).toBe('flat-cartoon');
    expect(resolveStyle(undefined, 'Why we yawn')).toBe('clean-light');
  });

  it('asks the planner for a style only under "Let AI choose"', () => {
    const input = { mode: 'topic', topic: 'Tea' } as const;
    expect(planPrompt(input, DEFAULT_SETTINGS).system).not.toContain('"style"');
    const auto = planPrompt(input, { ...DEFAULT_SETTINGS, styleAuto: true }).system;
    expect(auto).toContain('"style"');
    for (const id of ENABLED_TEMPLATES) expect(auto).toContain(id);
  });

  it('puts the chosen style on the storyboard and marks it as picked', async () => {
    const ctx = { llm: withStyle('chalkboard'), log: silent } as unknown as Context;
    const auto = { ...DEFAULT_SETTINGS, styleAuto: true };
    const sb = await plan(ctx, { mode: 'topic', topic: 'Saving money' }, auto, opts);
    expect(sb.settings.templateId).toBe('chalkboard');
    expect(sb.settings.styleAuto).toBe(true);
    expect('style' in sb).toBe(false);

    // No style from the planner (the offline stand-in): the keyword fallback decides.
    const offline = { llm: new FakeLLM(), log: silent } as unknown as Context;
    const sb2 = await plan(offline, { mode: 'topic', topic: 'Saving money' }, auto, opts);
    expect(sb2.settings.templateId).toBe('flat-cartoon');
  });

  it('keeps the chosen style when the user picked one', async () => {
    const ctx = { llm: withStyle('chalkboard'), log: silent } as unknown as Context;
    const sb = await plan(
      ctx,
      { mode: 'topic', topic: 'Saving money' },
      { ...DEFAULT_SETTINGS, templateId: 'bold-dark' },
      opts,
    );
    expect(sb.settings.templateId).toBe('bold-dark');
    expect(sb.settings.styleAuto).toBeUndefined();
  });
});

describe('stock keywords', () => {
  it('turns a picture description into a few search words', async () => {
    const { stockQuery } = await import('../src/steps/images');
    const q = stockQuery({
      id: 's1',
      role: 'body',
      narration: 'x',
      visual: { type: 'big_statement', text: ['x'] },
      emphasis: [],
      estDurationSec: 3,
      imagePrompt: 'A wide shot of a camel caravan crossing desert dunes at sunset',
    } as never);
    expect(q).toBe('camel caravan crossing desert');
  });
});

describe('mascot setting', () => {
  it('is on for Flat Cartoon unless turned off, and off for the others unless turned on', async () => {
    const { mascotOn } = await import('@autozenly/core');
    expect(mascotOn({ templateId: 'flat-cartoon' })).toBe(true);
    expect(mascotOn({ templateId: 'flat-cartoon', mascot: false })).toBe(false);
    expect(mascotOn({ templateId: 'bold-dark' })).toBe(false);
    expect(mascotOn({ templateId: 'bold-dark', mascot: true })).toBe(true);
  });
});
