import type { Transcriber, Word } from '@autozenly/core';
import { httpError } from './http';

type DeepgramResponse = {
  results?: {
    channels?: {
      alternatives?: {
        words?: {
          word: string;
          punctuated_word?: string;
          start: number;
          end: number;
          confidence: number;
        }[];
      }[];
    }[];
  };
};

export class DeepgramTranscriber implements Transcriber {
  readonly modelId: string;
  private readonly apiKey: string;

  constructor(opts: { apiKey: string; model?: string }) {
    this.apiKey = opts.apiKey;
    this.modelId = opts.model ?? 'nova-3';
  }

  async wordTimestamps(
    audio: Uint8Array,
    opts: { language: 'en'; signal?: AbortSignal },
  ): Promise<Word[]> {
    const params = new URLSearchParams({
      model: this.modelId,
      smart_format: 'true',
      punctuate: 'true',
      language: opts.language,
    });
    const res = await fetch(`https://api.deepgram.com/v1/listen?${params}`, {
      signal: opts.signal,
      method: 'POST',
      headers: { authorization: `Token ${this.apiKey}`, 'content-type': 'audio/mpeg' },
      body: audio,
    });
    if (!res.ok) throw await httpError('deepgram', res);
    const data = (await res.json()) as DeepgramResponse;
    const words = data.results?.channels?.[0]?.alternatives?.[0]?.words ?? [];
    return words.map((w) => ({
      text: w.punctuated_word ?? w.word,
      startMs: Math.round(w.start * 1000),
      endMs: Math.round(w.end * 1000),
      confidence: w.confidence,
    }));
  }
}
