import { type LLM, LLMOutputError, type Prompt } from '@autozenly/core';
import { type ZodType, z } from 'zod';
import { httpError } from './http';

type GeminiResponse = {
  candidates?: { content?: { parts?: { text?: string }[] }; finishReason?: string }[];
  promptFeedback?: { blockReason?: string };
};

/** Gemini via the REST API with JSON-schema structured output. */
export class GeminiLLM implements LLM {
  readonly modelId: string;
  private readonly apiKey: string;

  constructor(opts: { apiKey: string; model: string }) {
    this.apiKey = opts.apiKey;
    this.modelId = opts.model;
  }

  async generateJSON<T>(
    prompt: Prompt,
    schema: ZodType<T>,
    opts?: { model?: string; temperature?: number; signal?: AbortSignal },
  ): Promise<T> {
    const model = opts?.model ?? this.modelId;
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
    const res = await fetch(url, {
      signal: opts?.signal,
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': this.apiKey },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: prompt.system }] },
        contents: [{ role: 'user', parts: [{ text: prompt.user }] }],
        generationConfig: {
          temperature: opts?.temperature ?? 0.7,
          responseMimeType: 'application/json',
          responseJsonSchema: z.toJSONSchema(schema, { target: 'draft-7', io: 'input' }),
        },
      }),
    });
    if (!res.ok) throw await httpError('gemini', res);
    const data = (await res.json()) as GeminiResponse;
    const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? '';
    if (!text) {
      const reason =
        data.promptFeedback?.blockReason ?? data.candidates?.[0]?.finishReason ?? 'empty';
      throw new LLMOutputError('', `no output (${reason})`);
    }
    return parseJSON(text, schema);
  }
}

export function parseJSON<T>(text: string, schema: ZodType<T>): T {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch (e) {
    throw new LLMOutputError(text, `not valid JSON: ${(e as Error).message}`);
  }
  const res = schema.safeParse(data);
  if (!res.success) {
    const issues = res.error.issues
      .map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`)
      .join('\n');
    throw new LLMOutputError(text, issues);
  }
  return res.data;
}
