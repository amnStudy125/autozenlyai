import { narrationTokens, type Word } from '@autozenly/core';

/** Lowercase, strip punctuation; used on both sides before alignment. Same tokens as storyboard validation, so curly and straight apostrophes align. */
export function tokenize(text: string): string[] {
  return narrationTokens(text);
}

/** Normalized Levenshtein similarity in [0, 1]. */
export function similarity(a: string, b: string): number {
  if (a === b) return 1;
  const m = a.length;
  const n = b.length;
  if (!m || !n) return 0;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      cur[j] = Math.min((prev[j] ?? 0) + 1, (cur[j - 1] ?? 0) + 1, (prev[j - 1] ?? 0) + cost);
    }
    prev = cur;
  }
  return 1 - (prev[n] ?? 0) / Math.max(m, n);
}

const GAP = -0.4;

/**
 * Gives every script word a timestamp. Script and transcript tokens are aligned with
 * Needleman–Wunsch (substitution score from string similarity); script words with no match
 * get times interpolated between their matched neighbours.
 */
export function alignWords(script: string, transcript: Word[], audioMs: number): Word[] {
  // Display words keep their original casing and punctuation (captions use them);
  // alignment runs on their normalized tokens.
  const display = script.split(/\s+/).filter((w) => tokenize(w).length > 0);
  const s = display.map((w) => tokenize(w).join(''));
  const t = transcript.map((w) => tokenize(w.text).join(''));
  const n = s.length;
  const m = t.length;
  if (n === 0) return [];
  if (m === 0) return evenSpacing(display, audioMs);

  // Score matrix
  const score: number[][] = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  for (let i = 1; i <= n; i++) (score[i] as number[])[0] = i * GAP;
  for (let j = 1; j <= m; j++) (score[0] as number[])[j] = j * GAP;
  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      const sub = similarity(s[i - 1] as string, t[j - 1] as string) * 2 - 1;
      const row = score[i] as number[];
      const up = score[i - 1] as number[];
      row[j] = Math.max(
        (up[j - 1] as number) + sub,
        (up[j] as number) + GAP,
        (row[j - 1] as number) + GAP,
      );
    }
  }

  // Traceback
  const match: (number | null)[] = new Array(n).fill(null);
  let i = n;
  let j = m;
  while (i > 0 && j > 0) {
    const cur = (score[i] as number[])[j] as number;
    const diag = (score[i - 1] as number[])[j - 1] as number;
    const sub = similarity(s[i - 1] as string, t[j - 1] as string) * 2 - 1;
    if (Math.abs(cur - (diag + sub)) < 1e-9) {
      if (sub > 0) match[i - 1] = j - 1;
      i--;
      j--;
    } else if (Math.abs(cur - (((score[i - 1] as number[])[j] as number) + GAP)) < 1e-9) {
      i--;
    } else {
      j--;
    }
  }

  const words: Word[] = display.map((text, k) => {
    const idx = match[k];
    if (idx == null) return { text, startMs: Number.NaN, endMs: Number.NaN };
    const w = transcript[idx] as Word;
    return { text, startMs: w.startMs, endMs: w.endMs };
  });
  return interpolate(words, audioMs);
}

function interpolate(words: Word[], audioMs: number): Word[] {
  const out = words.map((w) => ({ ...w }));
  let k = 0;
  while (k < out.length) {
    if (!Number.isNaN((out[k] as Word).startMs)) {
      k++;
      continue;
    }
    let end = k;
    while (end < out.length && Number.isNaN((out[end] as Word).startMs)) end++;
    const from = k > 0 ? (out[k - 1] as Word).endMs : 0;
    const to = end < out.length ? (out[end] as Word).startMs : audioMs;
    const step = (to - from) / (end - k);
    for (let x = k; x < end; x++) {
      const w = out[x] as Word;
      w.startMs = Math.round(from + step * (x - k));
      w.endMs = Math.round(from + step * (x - k + 1));
    }
    k = end;
  }
  return out;
}

/** Last-resort fallback: spread words evenly across the audio. */
/** Pause weight after a word ending a sentence or clause (in characters' worth of time). */
const PAUSE_AFTER: [RegExp, number][] = [
  [/[.!?।]["')\]]*$/, 6],
  [/[,;:—–-]["')\]]*$/, 3],
];

/**
 * Word timings estimated from the text alone, for when nothing transcribes the audio (no
 * Deepgram key, or a Hindi voice): each word gets time in proportion to its length, plus a pause
 * after punctuation, spread across the whole clip.
 */
export function estimateTimings(script: string, audioMs: number): Word[] {
  const display = script.split(/\s+/).filter((w) => tokenize(w).length > 0);
  if (display.length === 0) return [];
  const weights = display.map((w) => {
    const letters = tokenize(w).join('').length;
    const pause = PAUSE_AFTER.find(([re]) => re.test(w))?.[1] ?? 0;
    return { speak: letters + 2, pause };
  });
  const total = weights.reduce((n, w) => n + w.speak + w.pause, 0);
  const msPer = audioMs / total;
  let t = 0;
  return display.map((text, i) => {
    const w = weights[i] as { speak: number; pause: number };
    const startMs = Math.round(t);
    t += w.speak * msPer;
    const endMs = Math.round(t);
    t += w.pause * msPer;
    return { text, startMs, endMs };
  });
}

export function evenSpacing(tokens: string[], audioMs: number): Word[] {
  // Accepts display words or a whole script.
  const step = audioMs / Math.max(tokens.length, 1);
  return tokens.map((text, i) => ({
    text,
    startMs: Math.round(i * step),
    endMs: Math.round((i + 1) * step),
  }));
}
