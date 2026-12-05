import { FakeLLM } from '@autozenly/adapters';
import { type Context, type LLM, LLMOutputError, type Settings } from '@autozenly/core';
import { describe, expect, it } from 'vitest';
import { ENABLED_VISUALS } from '../src/prompts';
import { plan } from '../src/steps/plan';
import { applyRevisionPatch, revise } from '../src/steps/revise';

const silent = { info() {}, warn() {}, error() {} };
const ctx = (llm: LLM) => ({ llm, log: silent }) as unknown as Context;

const settings: Settings = {
  lengthSec: 30,
  tone: 'simple',
  level: 'beginner',
  templateId: 'clean-light',
  voiceId: 'brian',
  voiceModel: 'eleven_flash_v2_5',
  voiceSpeed: 1.0,
  musicMood: 'calm',
  captions: true,
};

async function sampleStoryboard() {
  return plan(ctx(new FakeLLM()), { mode: 'topic', topic: 'How vaccines work' }, settings, {
    enabledVisuals: ENABLED_VISUALS,
  });
}

describe('applyRevisionPatch', () => {
  it('updates scenes, deletes scenes, reorders, and patches settings', async () => {
    const sb = await sampleStoryboard();
    const first = sb.scenes[0];
    if (!first) throw new Error('expected hook scene');
    const updated = applyRevisionPatch(
      sb,
      {
        title: 'Vaccines in 30 seconds',
        upsert: [
          {
            ...first,
            narration: 'Stop scrolling — here is how vaccines train your immune system.',
          },
        ],
        delete: ['s5'],
        order: ['s1', 's3', 's2', 's4', 's6'],
        settings: { templateId: 'bold-dark' },
      },
      ENABLED_VISUALS,
    );

    expect(updated.title).toBe('Vaccines in 30 seconds');
    expect(updated.settings.templateId).toBe('bold-dark');
    expect(updated.scenes.map((s) => s.id)).toEqual(['s1', 's3', 's2', 's4', 's6']);
    expect(updated.scenes[0]?.narration).toContain('Stop scrolling');
  });

  it('rejects a patch that breaks storyboard invariants (e.g. deletes hook)', async () => {
    const sb = await sampleStoryboard();
    expect(() =>
      applyRevisionPatch(sb, { upsert: [], delete: ['s1'] }, ENABLED_VISUALS),
    ).toThrowError(LLMOutputError);
  });
});

describe('revise', () => {
  it('applies offline template switch, hook edit, shorter, and general notes via FakeLLM', async () => {
    const sb = await sampleStoryboard();
    const c = ctx(new FakeLLM());

    const r1 = await revise(c, sb, 'Switch to Bold Dark', { enabledVisuals: ENABLED_VISUALS });
    expect(r1.storyboard.settings.templateId).toBe('bold-dark');
    expect(r1.summary).toContain('Bold Dark');

    const r2 = await revise(c, r1.storyboard, 'Make the hook punchier', {
      enabledVisuals: ENABLED_VISUALS,
    });
    expect(r2.storyboard.scenes[0]?.narration).toContain('Stop scrolling');

    const r3 = await revise(c, r2.storyboard, 'Make it shorter', {
      enabledVisuals: ENABLED_VISUALS,
    });
    expect(r3.storyboard.scenes.length).toBeLessThan(r2.storyboard.scenes.length);

    const r4 = await revise(c, r3.storyboard, 'Mention white blood cells in scene 2', {
      enabledVisuals: ENABLED_VISUALS,
    });
    expect(r4.storyboard.scenes[1]?.narration).toContain('white blood cells');

    const r5 = await revise(c, r4.storyboard, 'Change the title to Coffee and Sleep Science', {
      enabledVisuals: ENABLED_VISUALS,
    });
    expect(r5.storyboard.title).toBe('Coffee and Sleep Science');
    expect(r5.summary).toContain('Coffee and Sleep Science');
  });

  it('repairs an invalid patch on the second attempt', async () => {
    const sb = await sampleStoryboard();
    let calls = 0;
    const flaky: LLM = {
      modelId: 'flaky',
      generateJSON: async (_p, schema) => {
        calls++;
        if (calls === 1) {
          // Invalid: removes hook s1
          return schema.parse({ summary: 'bad', patch: { delete: ['s1'] } });
        }
        return schema.parse({
          summary: 'Switched to chalkboard.',
          patch: { settings: { templateId: 'chalkboard' } },
        });
      },
    };
    const res = await revise(ctx(flaky), sb, 'use chalkboard', {
      enabledVisuals: ENABLED_VISUALS,
    });
    expect(calls).toBe(2);
    expect(res.storyboard.settings.templateId).toBe('chalkboard');
  });
});
