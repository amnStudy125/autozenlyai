import type { MusicBed } from './music';
import type { Visual } from './storyboard';

export type Word = { text: string; startMs: number; endMs: number; confidence?: number };

/** Words aligned to the scene's script tokens. */
export type SceneTiming = { sceneId: string; audioKey: string; durationMs: number; words: Word[] };

export type CharTiming = { char: string; startMs: number; endMs: number };

/** Frame-exact instructions for the Remotion composition. */
export type RenderInput = {
  fps: 30;
  width: 1080;
  height: 1920;
  templateId: string;
  scenes: {
    id: string;
    fromFrame: number;
    durationFrames: number;
    audioKey: string;
    /** Background picture, animated behind the scene; absent means the plain template background. */
    imageKey?: string;
    /** "Photo: name / Pexels" for a stock photo, shown small on it. */
    imageCredit?: string;
    visual: Visual;
    cues: { itemIndex: number; frame: number }[];
  }[];
  captions: {
    fromFrame: number;
    toFrame: number;
    words: { text: string; frame: number; highlight: boolean }[];
  }[];
  /** Show Zeni the mascot on title, statement and closing scenes; absent means off. */
  mascot?: boolean;
  /** Background music, looped under the whole video; absent means no music. */
  music?: MusicBed;
  totalFrames: number;
};

export const FPS = 30;
/** Silence added after each scene's narration. */
export const SCENE_TAIL_MS = 300;

/** durationFrames = ceil((audioMs + 300) × fps / 1000), in integer math to avoid float error. */
export function sceneDurationFrames(audioMs: number, fps: number = FPS): number {
  return Math.ceil(((audioMs + SCENE_TAIL_MS) * fps) / 1000);
}

export function msToFrame(ms: number, fps: number = FPS): number {
  return Math.round((ms / 1000) * fps);
}
