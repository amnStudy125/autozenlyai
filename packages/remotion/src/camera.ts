/**
 * The "anti-slideshow" camera: every scene is split into short shots (a reframe at least every
 * ~3.5 s, cut on a spoken word), each shot moves slowly (push-in and pan), and the camera gives a
 * small punch on beats (spoken words about every 1.2 to 1.8 s), so something always moves.
 * Pure functions, so the plan is testable and the same on every render.
 */

/** Longest a single shot holds, in frames (3.5 s at 30 fps). */
export const MAX_SHOT_FRAMES = 105;
/** Shortest shot, so a reframe never flickers. */
export const MIN_SHOT_FRAMES = 30;
/** Beats (camera punch + accent pop) are at least this far apart… */
export const MIN_BEAT_GAP = 36;
/** …and never further apart than this (1.8 s at 30 fps). */
export const MAX_BEAT_GAP = 54;
/** How far a cut may move to land on a spoken word. */
const SNAP = 12;

export type Framing = { scale: number; x: number; y: number; pan: number };
export type Shot = { from: number; to: number; framing: Framing };

/**
 * Framings the shots cycle through: wide, tight left, tight right, a little higher. Kept small
 * enough that text inside the safe zone stays on screen and clear of the captions.
 */
export const FRAMINGS: readonly Framing[] = [
  { scale: 1.0, x: 0, y: 0, pan: 1 },
  { scale: 1.06, x: -18, y: -16, pan: -1 },
  { scale: 1.045, x: 20, y: -8, pan: 1 },
  { scale: 1.065, x: 0, y: -20, pan: -1 },
];
/** Push-in across one shot, and the beat punch on top. */
export const PUSH = 0.025;
export const PUNCH = 0.015;
const PUNCH_FRAMES = 10;

/**
 * Splits a scene into shots of at most MAX_SHOT_FRAMES, each cut moved to the nearest word start
 * when one is close. `variant` (the scene index) picks where the framing cycle starts.
 */
export function shotPlan(
  durationFrames: number,
  wordFrames: readonly number[],
  variant: number,
): Shot[] {
  const d = Math.max(1, Math.round(durationFrames));
  const n = Math.max(1, Math.ceil(d / MAX_SHOT_FRAMES));
  const cuts: number[] = [];
  for (let k = 1; k < n; k++) {
    const ideal = Math.round((k * d) / n);
    const near = wordFrames
      .filter((w) => Math.abs(w - ideal) <= SNAP)
      .sort((a, b) => Math.abs(a - ideal) - Math.abs(b - ideal))[0];
    const prev = cuts.at(-1) ?? 0;
    let cut = near ?? ideal;
    if (cut - prev < MIN_SHOT_FRAMES || d - cut < MIN_SHOT_FRAMES) cut = ideal;
    // A snapped cut must not leave the next shot too long either.
    if (cut - prev > MAX_SHOT_FRAMES) cut = prev + MAX_SHOT_FRAMES;
    cuts.push(cut);
  }
  const edges = [0, ...cuts, d];
  return edges.slice(0, -1).map((from, i) => ({
    from,
    to: edges[i + 1] ?? d,
    framing: FRAMINGS[(variant + i) % FRAMINGS.length] ?? (FRAMINGS[0] as Framing),
  }));
}

/**
 * Beat frames in a scene: spoken words at least MIN_BEAT_GAP apart, with fillers added so no gap
 * is longer than MAX_BEAT_GAP (also where nobody speaks). Starts after the scene's entrance.
 */
export function beatFrames(
  durationFrames: number,
  wordFrames: readonly number[],
  start = 12,
): number[] {
  const end = Math.max(0, durationFrames - 6);
  const picked: number[] = [];
  for (const w of [...wordFrames].sort((a, b) => a - b)) {
    if (w < start || w > end) continue;
    if (!picked.length || w - (picked.at(-1) as number) >= MIN_BEAT_GAP) picked.push(w);
  }
  const out: number[] = [];
  let last = start - MIN_BEAT_GAP;
  for (const b of [...picked, end + MAX_BEAT_GAP]) {
    // Fill a long gap before this beat with evenly spaced extra beats.
    const gap = b - last;
    if (gap > MAX_BEAT_GAP) {
      const parts = Math.ceil(gap / MAX_BEAT_GAP);
      for (let k = 1; k < parts; k++) {
        const f = Math.round(last + (k * gap) / parts);
        if (f >= start && f <= end) out.push(f);
      }
    }
    if (b <= end) out.push(b);
    last = b;
  }
  return out;
}

/** 0 → 1 → 0 bump right after the latest beat. */
export function beatPulse(frame: number, beats: readonly number[], len = PUNCH_FRAMES): number {
  let latest = -Infinity;
  for (const b of beats) if (b <= frame && b > latest) latest = b;
  const p = (frame - latest) / len;
  if (!(p >= 0 && p < 1)) return 0;
  return (1 - p) ** 2;
}

/** The shot that holds `frame`. */
export function shotAt(frame: number, shots: readonly Shot[]): Shot {
  return shots.find((s) => frame >= s.from && frame < s.to) ?? (shots.at(-1) as Shot);
}

/**
 * Scene types whose cards span the full safe width (80 px to 1000 px). Zooming in would push
 * them past the side margins and under the Reels buttons, so their camera never goes above 1x.
 */
export const WIDE_LAYOUTS: ReadonlySet<string> = new Set([
  'bullet_list',
  'numbered_steps',
  'process_flow',
  'comparison',
  'icon_grid',
  'timeline',
  'bar_chart',
]);
/** Safe side margin and the frame's centre, in px. */
const SIDE = 80;
const HALF = 540;

/**
 * The camera at `frame`: scale and offset for the scene's content. With `wide`, the shot moves
 * between 0.955x and 1x instead (a gentle pull back and settle), and the sideways move is
 * clamped so content that spans the safe width stays inside the 80 px margins.
 */
export function cameraAt(
  frame: number,
  shots: readonly Shot[],
  beats: readonly number[],
  wide = false,
) {
  const shot = shotAt(frame, shots);
  const t = Math.min(1, Math.max(0, (frame - shot.from) / Math.max(1, shot.to - shot.from)));
  const f = shot.framing;
  const scale = f.scale + PUSH * t + PUNCH * beatPulse(frame, beats);
  const x = f.x + f.pan * (t - 0.5) * 24;
  if (!wide) return { scale, x, y: f.y };
  const s = Math.min(1, 0.955 + (scale - 1) * 0.6);
  const room = (HALF - SIDE) * (1 - s);
  return { scale: s, x: Math.max(-room, Math.min(room, x)), y: f.y * 0.5 };
}

export function cameraTransform(
  frame: number,
  shots: readonly Shot[],
  beats: readonly number[],
  wide = false,
): string {
  const c = cameraAt(frame, shots, beats, wide);
  return `translate(${c.x.toFixed(2)}px, ${c.y.toFixed(2)}px) scale(${c.scale.toFixed(4)})`;
}

/**
 * The background moves less and the other way (parallax), always overscanned so its edges never
 * show: at least 6% bigger than the frame.
 */
export function backgroundTransform(
  frame: number,
  shots: readonly Shot[],
  beats: readonly number[],
): string {
  const c = cameraAt(frame, shots, beats);
  const scale = 1.06 + (c.scale - 1) * 0.5;
  return `translate(${(-c.x * 0.5).toFixed(2)}px, ${(-c.y * 0.4).toFixed(2)}px) scale(${scale.toFixed(4)})`;
}
