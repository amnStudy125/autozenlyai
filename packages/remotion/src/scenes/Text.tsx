import type { CSSProperties } from 'react';

/** How much larger a display font must be set than Inter to look the same size (1 for Inter). */
export function displayScale(charWidth: number): number {
  return Math.max(1, 0.56 / charWidth);
}

/** Smallest size for headline text: a little larger than the captions, so it always reads. */
export const MIN_HEADLINE = 64;

/**
 * Picks a font size for headline lines. It keeps each line on one row when that still gives a
 * large size; otherwise it sizes for two rows per line. It never goes below `min`: longer text
 * wraps onto more rows instead of shrinking (the scene frame scales down only as a last resort).
 */
export function fitSize(
  lines: string[],
  max: number,
  widthPx: number,
  charWidth = 0.56,
  min = MIN_HEADLINE,
): number {
  // Narrow display fonts (e.g. a chalk script) need a larger size to read as large.
  const scale = displayScale(charWidth);
  const floor = Math.round(min * scale);
  const ceiling = Math.round(max * scale);
  const longest = Math.max(1, ...lines.map((l) => l.trim().length));
  const oneRow = widthPx / (longest * charWidth);
  if (lines.length > 1 && oneRow >= 80 * scale) return Math.floor(Math.min(ceiling, oneRow));
  const twoRows = widthPx / ((Math.ceil(longest / 2) + 2) * charWidth);
  return Math.floor(Math.max(floor, Math.min(ceiling, twoRows)));
}

export const clampLines = (lines: number): CSSProperties => ({
  display: '-webkit-box',
  WebkitLineClamp: lines,
  WebkitBoxOrient: 'vertical',
  overflow: 'hidden',
});
