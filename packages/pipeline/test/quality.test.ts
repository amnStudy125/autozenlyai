import type { RenderInput, SceneTiming } from '@autozenly/core';
import { describe, expect, it } from 'vitest';
import { compose } from '../src/compose';
import { DEFAULT_SETTINGS, Storyboard } from '../src/project';
import { checkRenderInput, checkStoryboard, verdict } from '../src/quality';

type Raw = {
  id: string;
  role: string;
  narration: string;
  visual: object;
  emphasis?: string[];
  imagePrompt?: string;
};

const pad = (n: number) => Array.from({ length: n }, (_, i) => `word${i}`).join(' ');

/** A 30-second storyboard that passes every check: 75 words, varied layouts. */
function good(): Raw[] {
  return [
    {
      id: 's1',
      role: 'hook',
      narration: 'Why is the sky blue?',
      visual: { type: 'title_card', text: ['Why is the sky blue?'] },
      emphasis: ['blue'],
      imagePrompt: 'A blue sky',
    },
    {
      id: 's2',
      role: 'body',
      narration: `Sunlight holds every color ${pad(14)}`,
      visual: { type: 'big_statement', text: ['Sunlight holds', 'every color'] },
      emphasis: ['every color'],
      imagePrompt: 'A prism',
    },
    {
      id: 's3',
      role: 'body',
      narration: `Air scatters blue light most ${pad(13)}`,
      visual: { type: 'bullet_list', items: [{ label: 'Air' }, { label: 'Blue' }] },
      imagePrompt: 'Air',
    },
    {
      id: 's4',
      role: 'body',
      narration: `Blue reaches your eyes ${pad(14)}`,
      visual: { type: 'numbered_steps', items: [{ label: 'One' }, { label: 'Two' }] },
      imagePrompt: 'Eyes',
    },
    {
      id: 's5',
      role: 'closing',
      narration: `Follow for more ${pad(9)}`,
      visual: { type: 'closing_cta', text: ['Follow for more'] },
      imagePrompt: 'A lake',
    },
  ];
}

const sb = (scenes: Raw[], lengthSec: 30 | 60 | 90 = 30) =>
  Storyboard.parse({
    title: 'Sky',
    settings: { ...DEFAULT_SETTINGS, lengthSec },
    scenes: scenes.map((s) => ({ estDurationSec: 5, ...s })),
  });

const checks = (scenes: Raw[], lengthSec: 30 | 60 | 90 = 30) =>
  checkStoryboard(sb(scenes, lengthSec)).map((f) => `${f.severity} ${f.check}: ${f.message}`);

describe('checkStoryboard', () => {
  it('passes a well-formed storyboard', () => {
    expect(checks(good())).toEqual([]);
    expect(verdict(checkStoryboard(sb(good())))).toBe('pass');
  });

  it('fails narration far off the target length and warns when moderately off', () => {
    expect(checks(good(), 90)[0]).toMatch(/^fail length: narration is 71 words/);
    expect(checks(good(), 60)[0]).toMatch(/^fail length/);
    const longer = good();
    (longer[3] as Raw).narration += ` ${pad(20)}`; // 91 words, about 21% over 30 s
    expect(checks(longer)[0]).toMatch(/^warn length/);
  });

  it('skips the length check when asked (offline stand-in planner)', () => {
    const out = checkStoryboard(sb(good(), 90), { checkLength: false });
    expect(out.some((f) => f.check === 'length')).toBe(false);
  });

  it('warns about a slow or missing hook and a missing closing card', () => {
    const s = good();
    (s[0] as Raw).narration = `Why is the sky blue ${pad(8)}`;
    (s[0] as Raw).visual = { type: 'big_statement', text: ['Why blue?'] };
    (s[4] as Raw).visual = { type: 'big_statement', text: ['Bye'] };
    const out = checks(s).join('\n');
    expect(out).toMatch(/warn hook: scene 1 uses big_statement/);
    expect(out).toMatch(/warn hook: hook narration is 13 words/);
    expect(out).toMatch(/warn closing: last scene uses big_statement/);
  });

  it('warns about repeated and samey layouts', () => {
    const s = good();
    (s[2] as Raw).visual = { type: 'big_statement', text: ['Air'] };
    (s[3] as Raw).visual = { type: 'big_statement', text: ['Eyes'] };
    const out = checks(s).join('\n');
    expect(out).toMatch(/s2 and s3 both use big_statement/);
    expect(out).toMatch(/s3 and s4 both use big_statement/);
    expect(out).toMatch(/only 1 layout type/);
    expect(out).toMatch(/3 of 3 body scenes are big_statement/);
  });

  it('warns about highlights not spoken, long screen lines and missing picture prompts', () => {
    const s = good();
    (s[1] as Raw).emphasis = ['rainbow'];
    (s[1] as Raw).visual = {
      type: 'big_statement',
      text: ['one two three four five six seven eight nine'],
    };
    delete (s[2] as Raw).imagePrompt;
    delete (s[3] as Raw).imagePrompt;
    const out = checks(s).join('\n');
    expect(out).toMatch(/s2: highlight "rainbow" isn't in the narration/);
    expect(out).toMatch(/s2: on-screen line has 9 words/);
    expect(out).toMatch(/no imagePrompt for s3, s4/);
  });
});

describe('checkRenderInput', () => {
  const board = sb(good());
  const timing = (id: string, ms: number): SceneTiming => ({
    sceneId: id,
    audioKey: `audio/${id}.mp3`,
    durationMs: ms,
    words: [{ text: 'word', startMs: 0, endMs: 300 }],
  });
  const ri = (ms: number) =>
    compose(board, new Map(board.scenes.map((s) => [s.id, timing(s.id, ms)])));

  it('passes a composed video near the target length', () => {
    expect(checkRenderInput(ri(5700), board, { voiced: true })).toEqual([]);
  });

  it('flags a video far from the target only when the voice is real', () => {
    const short = ri(2000);
    expect(checkRenderInput(short, board, { voiced: true })[0]).toMatchObject({
      check: 'duration',
      severity: 'fail',
    });
    expect(
      checkRenderInput(short, board, { voiced: false }).some((f) => f.check === 'duration'),
    ).toBe(false);
  });

  it('flags very short scenes, stray cues and broken captions', () => {
    const r = JSON.parse(JSON.stringify(ri(5700))) as RenderInput;
    const s0 = r.scenes[0] as RenderInput['scenes'][number];
    s0.durationFrames = 30;
    s0.cues.push({ itemIndex: 9, frame: 99_999 });
    (r.captions[0] as RenderInput['captions'][number]).toFrame = r.totalFrames + 5;
    const kinds = checkRenderInput(r, board, { voiced: false }).map(
      (f) => `${f.severity} ${f.check}`,
    );
    expect(kinds).toEqual(expect.arrayContaining(['warn pacing', 'fail cues', 'fail captions']));
  });
});
