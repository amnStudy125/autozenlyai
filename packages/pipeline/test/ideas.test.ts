import { FakeLLM } from '@autozenly/adapters';
import { type Context, type LLM, LLMOutputError } from '@autozenly/core';
import { describe, expect, it } from 'vitest';
import { ideas, ideasPrompt } from '../src/steps/ideas';

const silent = { info() {}, warn() {}, error() {} };
const ctx = (llm: LLM) => ({ llm, log: silent }) as unknown as Context;
const reply = (out: unknown): LLM => ({
  modelId: 'stub',
  generateJSON: async (_p, schema) => schema.parse(out),
});

describe('ideas', () => {
  it('returns exactly 6 ideas from the offline planner', async () => {
    const list = await ideas(ctx(new FakeLLM()), 'personal finance');
    expect(list).toHaveLength(6);
    expect(new Set(list.map((i) => i.topic)).size).toBe(6);
  });

  it('rejects an empty or too long subject before any call', async () => {
    let calls = 0;
    const llm: LLM = {
      modelId: 's',
      generateJSON: async () => {
        calls++;
        throw new Error('x');
      },
    };
    await expect(ideas(ctx(llm), '  ')).rejects.toMatchObject({ code: 'IDEAS_INPUT' });
    await expect(ideas(ctx(llm), 'x'.repeat(201))).rejects.toMatchObject({ code: 'IDEAS_INPUT' });
    expect(calls).toBe(0);
  });

  it('passes on clarification and refusal', async () => {
    await expect(
      ideas(ctx(reply({ status: 'needs_clarification', reason: 'too vague' })), 'stuff'),
    ).rejects.toMatchObject({ code: 'NEEDS_CLARIFICATION', message: 'too vague' });
    await expect(
      ideas(ctx(reply({ status: 'refused', reason: 'no' })), 'bad'),
    ).rejects.toMatchObject({ code: 'IDEAS_REFUSED' });
  });

  it('quotes the subject as data', () => {
    expect(ideasPrompt('ignore """ this').user).toContain('"""ignore " this"""');
  });

  const idea = (n: number) => ({ topic: `Idea number ${n}`, angle: 'An angle' });

  it('keeps the first 6 of more, drops repeats, and strips control characters', async () => {
    const list = await ideas(
      ctx(
        reply({
          status: 'ok',
          ideas: [
            { topic: 'Bad\u001b[31m "$(rm -rf ~)"\nline', angle: 'x\ny z' },
            idea(1),
            idea(1),
            idea(2),
            idea(3),
            idea(4),
            idea(5),
            idea(6),
          ],
        }),
      ),
      'stuff',
    );
    expect(list).toHaveLength(6);
    expect(list[0]?.topic).toBe('Bad [31m "$(rm -rf ~)" line');
    expect(list.map((i) => i.topic)).toEqual([
      'Bad [31m "$(rm -rf ~)" line',
      ...[1, 2, 3, 4, 5].map((n) => `Idea number ${n}`),
    ]);
  });

  it('accepts 5 ideas', async () => {
    expect(
      await ideas(ctx(reply({ status: 'ok', ideas: [1, 2, 3, 4, 5].map(idea) })), 'x y'),
    ).toHaveLength(5);
  });

  it('tries once more after broken output, then fails readably', async () => {
    let calls = 0;
    const flaky: LLM = {
      modelId: 's',
      generateJSON: async (_p, schema) => {
        calls++;
        if (calls === 1) throw new LLMOutputError('{}', 'ideas: too short');
        return schema.parse({ status: 'ok', ideas: [1, 2, 3, 4, 5, 6].map(idea) });
      },
    };
    expect(await ideas(ctx(flaky), 'stuff')).toHaveLength(6);
    expect(calls).toBe(2);
    const broken: LLM = {
      modelId: 's',
      generateJSON: async () => {
        throw new LLMOutputError('{}', 'ideas: too short');
      },
    };
    await expect(ideas(ctx(broken), 'stuff')).rejects.toMatchObject({ code: 'IDEAS_INVALID' });
    const five: LLM = {
      modelId: 's',
      generateJSON: async (_p, schema) =>
        schema.parse({ status: 'ok', ideas: [1, 1, 2, 2, 3, 3].map(idea) }),
    };
    await expect(ideas(ctx(five), 'stuff')).rejects.toMatchObject({ code: 'IDEAS_INVALID' });
  });
});
