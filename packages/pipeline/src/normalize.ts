/**
 * Rewrites narration so the voice reads it correctly. The original text is kept for captions.
 * "$1.5M" → "1.5 million dollars", "40%" → "40 percent", "AI" → "A.I."
 */
const ACRONYMS: Record<string, string> = {
  AI: 'A.I.',
  API: 'A.P.I.',
  CEO: 'C.E.O.',
  DNA: 'D.N.A.',
  UV: 'U.V.',
  USA: 'U.S.A.',
  UK: 'U.K.',
  GDP: 'G.D.P.',
  CPU: 'C.P.U.',
  GPU: 'G.P.U.',
};

const SCALE: Record<string, string> = { K: 'thousand', M: 'million', B: 'billion', T: 'trillion' };

export function normalizeForSpeech(text: string): string {
  let out = text;
  // $1.5M / $20K / $300
  out = out.replace(/\$(\d+(?:\.\d+)?)(?:\s?([KMBT])\b)?/g, (_, n: string, s?: string) =>
    s ? `${n} ${SCALE[s]} dollars` : `${n} dollars`,
  );
  // 1.5M / 20K without currency
  out = out.replace(
    /\b(\d+(?:\.\d+)?)([KMBT])\b/g,
    (_, n: string, s: string) => `${n} ${SCALE[s]}`,
  );
  out = out.replace(/(\d)\s*%/g, '$1 percent');
  out = out.replace(/&/g, ' and ');
  out = out.replace(/\b[A-Z]{2,4}\b/g, (w) => ACRONYMS[w] ?? w);
  return out.replace(/\s{2,}/g, ' ').trim();
}
