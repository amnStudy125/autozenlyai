import { narrationTokens, type RenderInput, type Storyboard } from '@autozenly/core';

/**
 * Automated quality checks for a planned (and optionally composed) video, used by the test set.
 * They catch what a person would otherwise spot by watching: wrong length, a weak opening,
 * the same layout over and over, highlights that never show up in the captions.
 */

export type Severity = 'fail' | 'warn';
export type Finding = { check: string; severity: Severity; message: string };

export const WORDS_PER_SECOND = 2.5;
/** The hook should land in about three seconds. */
const HOOK_MAX_WORDS = 9;
const SCREEN_LINE_MAX_WORDS = 8;
/** A scene shorter than this flashes past before its layout finishes animating. */
const MIN_SCENE_FRAMES = 45;

const words = (t: string) => narrationTokens(t).length;

export function checkStoryboard(sb: Storyboard, opts: { checkLength?: boolean } = {}): Finding[] {
  const out: Finding[] = [];
  const add = (check: string, severity: Severity, message: string) =>
    out.push({ check, severity, message });
  const scenes = sb.scenes;
  const target = sb.settings.lengthSec;

  // Length: the planner aims at 2.5 words per second.
  const total = scenes.reduce((n, s) => n + words(s.narration), 0);
  const estSec = total / WORDS_PER_SECOND;
  const off = Math.abs(estSec - target) / target;
  if (opts.checkLength === false) {
    // Skipped: e.g. the offline stand-in planner, whose sample has a fixed length.
  } else if (off > 0.3) {
    add(
      'length',
      'fail',
      `narration is ${total} words (~${estSec.toFixed(0)} s); target ${target} s`,
    );
  } else if (off > 0.15) {
    add(
      'length',
      'warn',
      `narration is ${total} words (~${estSec.toFixed(0)} s); target ${target} s`,
    );
  }

  const first = scenes[0];
  if (first) {
    if (first.visual.type !== 'title_card') {
      add('hook', 'warn', `scene 1 uses ${first.visual.type}, not title_card`);
    }
    const n = words(first.narration);
    if (n > HOOK_MAX_WORDS) add('hook', 'warn', `hook narration is ${n} words (over ~3 s)`);
  }
  const last = scenes.at(-1);
  if (last && last.visual.type !== 'closing_cta') {
    add('closing', 'warn', `last scene uses ${last.visual.type}, not closing_cta`);
  }

  // Variety: no layout twice in a row, a few different layouts, big statements not dominating.
  scenes.forEach((s, i) => {
    const prev = scenes[i - 1];
    if (prev && prev.visual.type === s.visual.type) {
      add('variety', 'warn', `${prev.id} and ${s.id} both use ${s.visual.type}`);
    }
  });
  const body = scenes.slice(1, -1);
  const kinds = new Set(body.map((s) => s.visual.type));
  const wanted = Math.min(3, body.length);
  if (kinds.size < wanted) {
    add(
      'variety',
      'warn',
      `body scenes use only ${kinds.size} layout type(s): ${[...kinds].join(', ')}`,
    );
  }
  const statements = body.filter((s) => s.visual.type === 'big_statement').length;
  if (statements > body.length / 2) {
    add('variety', 'warn', `${statements} of ${body.length} body scenes are big_statement`);
  }

  for (const s of scenes) {
    const spoken = new Set(narrationTokens(s.narration));
    for (const e of s.emphasis) {
      const toks = narrationTokens(e);
      if (!toks.length || !toks.every((t) => spoken.has(t))) {
        add('emphasis', 'warn', `${s.id}: highlight "${e}" isn't in the narration`);
      }
    }
    for (const line of s.visual.text ?? []) {
      const n = words(line);
      if (n > SCREEN_LINE_MAX_WORDS) {
        add('screen-text', 'warn', `${s.id}: on-screen line has ${n} words: "${line}"`);
      }
    }
  }
  const noPicture = scenes.filter((s) => !s.imagePrompt).map((s) => s.id);
  if (noPicture.length) {
    add('picture', 'warn', `no imagePrompt for ${noPicture.join(', ')}`);
  }
  return out;
}

/**
 * Checks on the composed video. `voiced` is false for offline runs, whose stand-in voice has no
 * real pacing, so the length check is skipped.
 */
export function checkRenderInput(
  ri: RenderInput,
  sb: Storyboard,
  opts: { voiced: boolean },
): Finding[] {
  const out: Finding[] = [];
  const add = (check: string, severity: Severity, message: string) =>
    out.push({ check, severity, message });
  const sec = ri.totalFrames / ri.fps;
  const target = sb.settings.lengthSec;
  if (opts.voiced) {
    const off = Math.abs(sec - target) / target;
    if (off > 0.25) add('duration', 'fail', `video is ${sec.toFixed(1)} s; target ${target} s`);
    else if (off > 0.15)
      add('duration', 'warn', `video is ${sec.toFixed(1)} s; target ${target} s`);
  }
  for (const s of ri.scenes) {
    const end = s.fromFrame + s.durationFrames;
    if (s.durationFrames < MIN_SCENE_FRAMES) {
      add('pacing', 'warn', `${s.id} lasts ${(s.durationFrames / ri.fps).toFixed(1)} s`);
    }
    for (const c of s.cues) {
      if (c.frame < s.fromFrame || c.frame >= end) {
        add('cues', 'fail', `${s.id}: item ${c.itemIndex} appears outside its scene`);
      }
    }
  }
  if (sb.settings.captions && ri.captions.length === 0) {
    add('captions', 'fail', 'captions are on but none were made');
  }
  for (const c of ri.captions) {
    if (c.toFrame <= c.fromFrame || c.toFrame > ri.totalFrames) {
      add('captions', 'fail', `caption at frame ${c.fromFrame} has a bad end (${c.toFrame})`);
    }
  }
  return out;
}

export function verdict(findings: Finding[]): 'pass' | 'warn' | 'fail' {
  if (findings.some((f) => f.severity === 'fail')) return 'fail';
  return findings.length ? 'warn' : 'pass';
}
