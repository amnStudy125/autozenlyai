import { type LLM, type Prompt, StepError } from '@autozenly/core';
import { type ZodType, z } from 'zod';
import { parseJSON } from './gemini';
import { httpError } from './http';

const URL = 'https://openrouter.ai/api/v1/chat/completions';

type ChatResponse = {
  choices?: { message?: { content?: string | null }; finish_reason?: string }[];
  error?: { code?: number | string; message?: string };
};

/**
 * Any model on OpenRouter (Claude, GPT, DeepSeek, ...) through its OpenAI-compatible API.
 * Asks for JSON-schema output; models that don't support it fall back to plain JSON mode,
 * with the schema in the system prompt either way.
 */
export class OpenRouterLLM implements LLM {
  readonly modelId: string;
  private readonly model: string;
  private readonly apiKey: string;
  private readonly keyName: string;

  /** keyName is the .env variable the key came from, named in the bad-key message. */
  constructor(opts: { apiKey: string; model: string; keyName?: string }) {
    this.apiKey = opts.apiKey;
    this.keyName = opts.keyName ?? 'OPENROUTER_API_KEY';
    this.model = opts.model;
    this.modelId = `openrouter:${opts.model}`;
  }

  async generateJSON<T>(
    prompt: Prompt,
    schema: ZodType<T>,
    opts?: { model?: string; temperature?: number; signal?: AbortSignal },
  ): Promise<T> {
    const jsonSchema = portableSchema(z.toJSONSchema(schema, { target: 'draft-7', io: 'input' }));
    const system = `${prompt.system}\n\nReply with one JSON object only, matching this JSON Schema:\n${JSON.stringify(jsonSchema)}`;
    const send = (responseFormat: object) =>
      fetch(URL, {
        signal: opts?.signal,
        method: 'POST',
        headers: {
          authorization: `Bearer ${this.apiKey}`,
          'content-type': 'application/json',
          'x-title': 'AutoZenly',
        },
        body: JSON.stringify({
          model: opts?.model ?? this.model,
          temperature: opts?.temperature ?? 0.7,
          messages: [
            { role: 'system', content: system },
            { role: 'user', content: prompt.user },
          ],
          response_format: responseFormat,
        }),
      });

    let res = await send({
      type: 'json_schema',
      json_schema: { name: 'output', strict: false, schema: jsonSchema },
    });
    if (res.status === 400 || res.status === 404) {
      const body = await res.clone().text();
      // Providers differ in which schema keywords they accept; plain JSON mode always works.
      if (/response_format|json_schema|structured|schema/i.test(body)) {
        res = await send({ type: 'json_object' });
      }
    }
    if (res.status === 401) {
      const body = await res.text().catch(() => '');
      throw new StepError(
        'OPENROUTER_HTTP_401',
        `OpenRouter rejected the key (${body.slice(0, 120)}). Check ${this.keyName} in .env, or create a new key at openrouter.ai/settings/keys.`,
        false,
      );
    }
    if (res.status === 402) {
      const body = await res.text().catch(() => '');
      throw new StepError(
        'OPENROUTER_HTTP_402',
        `OpenRouter account is out of credit (${body.slice(0, 120)}). Add credit at openrouter.ai/settings/credits.`,
        false,
      );
    }
    if (res.status === 403) {
      const body = await res.text().catch(() => '');
      throw new StepError(
        'OPENROUTER_HTTP_403',
        `OpenRouter's moderation flagged the request (${body.slice(0, 200)}). Try a different topic or wording.`,
        false,
      );
    }
    if (!res.ok) throw await httpError('openrouter', res);

    const data = (await res.json()) as ChatResponse;
    if (data.error) {
      const code = Number(data.error.code) || 0;
      throw new StepError(
        `OPENROUTER_ERROR_${code || 'UNKNOWN'}`,
        `openrouter: ${data.error.message ?? 'unknown error'}`,
        code === 429 || code >= 500,
      );
    }
    const text = data.choices?.[0]?.message?.content ?? '';
    if (!text) {
      // Cut off by length or a content filter: asking again gives the same result, so don't retry.
      const reason = data.choices?.[0]?.finish_reason ?? 'empty';
      throw new StepError(
        'OPENROUTER_EMPTY',
        `openrouter returned no output (${reason})`,
        !['length', 'content_filter'].includes(reason),
      );
    }
    return parseJSON(stripFences(text), schema);
  }
}

/**
 * Rewrites `oneOf` (from discriminated unions) as `anyOf`, which more providers accept,
 * Anthropic included. The result still validates the same outputs here, since zod checks them.
 */
export function portableSchema<T>(node: T): T {
  if (Array.isArray(node)) return node.map(portableSchema) as T;
  if (node && typeof node === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(node)) out[k === 'oneOf' ? 'anyOf' : k] = portableSchema(v);
    return out as T;
  }
  return node;
}

/** Some models wrap JSON in ```json fences even in JSON mode. */
export function stripFences(text: string): string {
  const m = text.trim().match(/^```(?:json)?\s*([\s\S]*?)\s*```$/);
  return m?.[1] ?? text.trim();
}
