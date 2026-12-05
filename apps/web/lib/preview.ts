import type { RenderInput, Scene, SceneTiming, Storyboard, Word } from '@autozenly/core';
import { compose } from '@autozenly/pipeline';

const WORDS_PER_SECOND = 2.5;

/** Even word spacing at 2.5 words/sec, used to preview a storyboard before it is voiced. */
function estimateSceneTiming(scene: Scene): SceneTiming {
  const tokens = scene.narration.split(/\s+/).filter(Boolean);
  const msPerWord = 1000 / WORDS_PER_SECOND;
  const words: Word[] = tokens.map((text, i) => ({
    text,
    startMs: Math.round(i * msPerWord),
    endMs: Math.round((i + 1) * msPerWord),
  }));
  return {
    sceneId: scene.id,
    audioKey: `preview/${scene.id}`,
    durationMs: Math.max(800, Math.round(tokens.length * msPerWord)),
    words,
  };
}

/**
 * A render input with estimated timing, so the Remotion composition can be played in the browser
 * before any voice or render work is done.
 */
export function previewRenderInput(sb: Storyboard): RenderInput {
  const timings = new Map(sb.scenes.map((s) => [s.id, estimateSceneTiming(s)]));
  return compose(sb, timings);
}
