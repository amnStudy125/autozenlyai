import { createHash } from 'node:crypto';
import { deflateSync } from 'node:zlib';
import type {
  CharTiming,
  ImageGen,
  ImageResult,
  LLM,
  Prompt,
  Transcriber,
  TTS,
  TTSCredits,
  TTSResult,
  Word,
} from '@autozenly/core';
import type { ZodType } from 'zod';
import { parseJSON } from './gemini';

/**
 * Offline stand-ins so the whole pipeline runs without API keys or credits.
 * The fake LLM writes a fixed-shape storyboard about the topic; the fake TTS makes a quiet tone
 * at ~2.5 words per second with character timings; the fake transcriber always fails, which
 * exercises the character-timing fallback; the fake image source draws gradients.
 */
export class FakeLLM implements LLM {
  readonly modelId = 'fake-llm';

  async generateJSON<T>(prompt: Prompt, schema: ZodType<T>): Promise<T> {
    const quoted = prompt.user.match(/"""([\s\S]*?)"""/)?.[1]?.trim() ?? 'this topic';
    const topic = quoted.split('\n')[0]?.slice(0, 80) ?? 'this topic';
    const short = topic.length > 40 ? `${topic.slice(0, 37)}...` : topic;
    if (prompt.user.startsWith('Revise this storyboard')) {
      return parseJSON(JSON.stringify(fakeRevision(prompt.user, quoted)), schema);
    }
    if (prompt.user.startsWith('Suggest video ideas')) {
      const ideas = [
        'Why it matters',
        'How it works',
        'A common myth',
        'A surprising fact',
        'Where it started',
        'What comes next',
      ].map((angle) => ({
        topic: `${angle}: ${topic}`.slice(0, 200),
        angle: `Offline sample idea about ${short}`,
      }));
      return parseJSON(JSON.stringify({ status: 'ok', ideas }), schema);
    }
    const scenes = [
      {
        id: 's1',
        role: 'hook',
        narration: `Ever wondered about ${topic.replace(/[?.!\s]+$/, '')}? Here is the short version.`,
        visual: { type: 'title_card', description: 'The topic as a large title', text: [short] },
        emphasis: ['short'],
        estDurationSec: 4,
      },
      {
        id: 's2',
        role: 'body',
        narration: 'This is an offline sample storyboard, made without calling Gemini.',
        visual: { type: 'big_statement', text: ['Offline sample', 'storyboard'] },
        emphasis: ['offline'],
        estDurationSec: 5,
      },
      {
        id: 's3',
        role: 'body',
        narration:
          'Every video follows the same steps: first a plan, then a voice, then timing, and finally a render.',
        visual: {
          type: 'bullet_list',
          items: [
            { label: 'Plan the story', cue: 'plan' },
            { label: 'Record the voice', cue: 'voice' },
            { label: 'Sync the timing', cue: 'timing' },
            { label: 'Render the video', cue: 'render' },
          ],
        },
        emphasis: ['steps'],
        estDurationSec: 8,
      },
      {
        id: 's4',
        role: 'body',
        narration: 'Captions follow each spoken word, so viewers can watch with the sound off.',
        // A free-text type plus a description, as real planners sometimes return; the plan step
        // maps it onto the comparison component and keeps the description.
        visual: {
          type: 'split screen',
          description: 'Two columns side by side: sound on versus sound off',
          text: ['Sound on', 'Sound off'],
          left: [{ label: 'Hear every word', cue: 'spoken' }],
          right: [{ label: 'Read the captions', cue: 'captions' }],
        },
        emphasis: ['captions'],
        estDurationSec: 6,
      },
      {
        id: 's5',
        role: 'body',
        narration: 'Real keys for Gemini, ElevenLabs and Deepgram replace these stand-ins.',
        visual: {
          type: 'bullet_list',
          items: [
            { label: 'Gemini writes the script', cue: 'Gemini' },
            { label: 'ElevenLabs speaks it', cue: 'ElevenLabs' },
            { label: 'Deepgram times it', cue: 'Deepgram' },
          ],
        },
        emphasis: [],
        estDurationSec: 6,
      },
      {
        id: 's6',
        role: 'closing',
        narration: 'That is the whole engine, from one idea to one video. Follow for more.',
        visual: { type: 'closing_cta', text: ['One idea.', 'One video.'] },
        emphasis: ['one'],
        estDurationSec: 5,
      },
    ];
    const lengthSec = Number(prompt.system.match(/target (\d+) seconds/)?.[1] ?? 30);
    const total = scenes.reduce((s, x) => s + x.estDurationSec, 0);
    // Keep the estimate inside ±15% of the target so the resize pass is not triggered.
    for (const s of scenes) s.estDurationSec = +((s.estDurationSec * lengthSec) / total).toFixed(1);
    // Hinglish storyboards need a voiceText per scene; the stand-in reuses the narration.
    const hinglish = prompt.system.includes('voiceText (required in every scene)');
    const out = hinglish ? scenes.map((s) => ({ ...s, voiceText: s.narration })) : scenes;
    return parseJSON(
      JSON.stringify({ status: 'ok', title: topic.slice(0, 100), scenes: out }),
      schema,
    );
  }
}

const SAMPLE_RATE = 22_050;

/** 16-bit mono PCM WAV with a very quiet 220 Hz tone, so players show a real waveform. */
export function toneWav(durationMs: number): Uint8Array {
  const samples = Math.round((durationMs / 1000) * SAMPLE_RATE);
  const buf = Buffer.alloc(44 + samples * 2);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + samples * 2, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(SAMPLE_RATE, 24);
  buf.writeUInt32LE(SAMPLE_RATE * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(samples * 2, 40);
  for (let i = 0; i < samples; i++) {
    buf.writeInt16LE(Math.round(Math.sin((2 * Math.PI * 220 * i) / SAMPLE_RATE) * 600), 44 + i * 2);
  }
  return new Uint8Array(buf);
}

export class FakeTTS implements TTS {
  /** Pretend plan usage; the default is a fresh 10,000-character free plan. */
  constructor(private readonly plan: TTSCredits | null = { used: 0, limit: 10_000 }) {}

  async credits(): Promise<TTSCredits | null> {
    return this.plan;
  }

  async synthesize(
    text: string,
    _voice: unknown,
    opts: { model?: string; speed: number },
  ): Promise<TTSResult> {
    const words = text.split(/\s+/).filter(Boolean);
    const msPerWord = 400 / opts.speed; // 2.5 words per second
    const durationMs = Math.max(800, Math.round(words.length * msPerWord));
    const charTimings: CharTiming[] = [];
    let t = 0;
    words.forEach((w, wi) => {
      const per = msPerWord / (w.length + 1);
      for (const ch of w) {
        charTimings.push({ char: ch, startMs: Math.round(t), endMs: Math.round(t + per) });
        t += per;
      }
      if (wi < words.length - 1) {
        charTimings.push({ char: ' ', startMs: Math.round(t), endMs: Math.round(t + per) });
        t += per;
      }
    });
    return { audio: toneWav(durationMs), format: 'wav', durationMs, charTimings };
  }
}

export class FakeTranscriber implements Transcriber {
  readonly modelId = 'fake-stt';

  async wordTimestamps(): Promise<Word[]> {
    throw new Error('offline mode: no transcriber');
  }
}

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (const b of buf) c = (CRC_TABLE[(c ^ b) & 0xff] as number) ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

/** A small RGB PNG with a vertical two-color gradient, so offline runs exercise the image path. */
export function gradientPng(width: number, height: number, top: number[], bottom: number[]) {
  const raw = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0; y < height; y++) {
    const t = y / Math.max(1, height - 1);
    const row = y * (width * 3 + 1);
    raw[row] = 0; // filter: none
    for (let x = 0; x < width; x++) {
      for (let c = 0; c < 3; c++) {
        const v = (top[c] ?? 0) * (1 - t) + (bottom[c] ?? 0) * t;
        raw[row + 1 + x * 3 + c] = Math.round(v);
      }
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr.writeUInt8(8, 8); // bit depth
  ihdr.writeUInt8(2, 9); // color type: RGB
  return new Uint8Array(
    Buffer.concat([
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      pngChunk('IHDR', ihdr),
      pngChunk('IDAT', deflateSync(raw)),
      pngChunk('IEND', Buffer.alloc(0)),
    ]),
  );
}

/** Offline stand-in for an image model: a gradient whose colors come from the prompt. */
export class FakeImageGen implements ImageGen {
  readonly modelId = 'fake-images';

  async generate(prompt: string): Promise<ImageResult> {
    const h = createHash('sha1').update(prompt).digest();
    const top = [h[0] ?? 0, h[1] ?? 0, h[2] ?? 0];
    const bottom = [h[3] ?? 0, h[4] ?? 0, h[5] ?? 0];
    return { image: gradientPng(270, 480, top, bottom), format: 'png' };
  }
}

type FakeScene = {
  id: string;
  role: 'hook' | 'body' | 'closing';
  narration: string;
  visual: { type: string; text?: string[]; [k: string]: unknown };
  emphasis?: string[];
  imagePrompt?: string;
  estDurationSec: number;
};

type FakeStoryboard = {
  title?: string;
  scenes?: FakeScene[];
  settings?: Record<string, unknown>;
};

/** Deterministic offline stand-in for storyboard revision chat (patch mode). */
function fakeRevision(userPrompt: string, instruction: string) {
  const marker = 'Current storyboard JSON:\n';
  const idx = userPrompt.indexOf(marker);
  let sb: FakeStoryboard = {};
  if (idx !== -1) {
    try {
      const rawJson =
        userPrompt.slice(idx + marker.length).split('\n\nYour previous output')[0] ?? '';
      sb = JSON.parse(rawJson.trim()) as FakeStoryboard;
    } catch {
      sb = {};
    }
  }
  const scenes = sb.scenes ?? [];
  const lower = instruction.toLowerCase();

  // Title change
  const titleMatch = instruction
    .trim()
    .match(/(?:change|set|rename|update)\s+(?:the\s+)?title\s+to\s+["'“”]?(.+?)["'“”]?[.!?]?$/i);
  if (titleMatch?.[1]) {
    const title = titleMatch[1].trim().slice(0, 100);
    if (title.length > 0) {
      return {
        summary: `Updated the title to "${title}".`,
        patch: { title },
      };
    }
  }

  // Template switch
  if (lower.includes('chalkboard')) {
    return {
      summary: 'Switched template to Chalkboard.',
      patch: { settings: { templateId: 'chalkboard' } },
    };
  }
  if (lower.includes('bold dark') || lower.includes('bold-dark') || lower.includes('dark')) {
    return {
      summary: 'Switched template to Bold Dark.',
      patch: { settings: { templateId: 'bold-dark' } },
    };
  }
  if (lower.includes('clean light') || lower.includes('clean-light') || lower.includes('light')) {
    return {
      summary: 'Switched template to Clean Light.',
      patch: { settings: { templateId: 'clean-light' } },
    };
  }

  // Shorter / trim
  if (lower.includes('shorter') || lower.includes('trim') || lower.includes('cut')) {
    const body = scenes.filter((s) => s.role === 'body');
    if (scenes.length > 5 && body.length > 3) {
      const drop = body[body.length - 1];
      if (drop) {
        return {
          summary: `Removed scene ${drop.id} to make the video shorter.`,
          patch: { delete: [drop.id] },
        };
      }
    }
    const target = body[0] ?? scenes[0];
    if (target) {
      const nextSec = Math.max(3, Math.round(target.estDurationSec * 0.8));
      return {
        summary: `Tightened pacing on scene ${target.id} to ${nextSec}s.`,
        patch: { upsert: [{ ...target, estDurationSec: nextSec }] },
      };
    }
  }

  // Hook / opening
  const hook = scenes.find((s) => s.role === 'hook') ?? scenes[0];
  if (hook && (lower.includes('hook') || lower.includes('punch') || lower.includes('opening'))) {
    const title = (sb.title ?? 'this topic').slice(0, 50);
    return {
      summary: 'Made the opening hook punchier.',
      patch: {
        upsert: [
          {
            ...hook,
            narration: `Stop scrolling — here is what most people miss about ${title}.`,
            visual:
              hook.visual.type === 'title_card' || hook.visual.type === 'big_statement'
                ? { ...hook.visual, text: [title.slice(0, 40), 'The real story'] }
                : hook.visual,
          },
        ],
      },
    };
  }

  // Closing / CTA
  const closing = scenes.find((s) => s.role === 'closing') ?? scenes[scenes.length - 1];
  if (closing && (lower.includes('closing') || lower.includes('cta') || lower.includes('ending'))) {
    return {
      summary: 'Updated the closing call to action.',
      patch: {
        upsert: [
          {
            ...closing,
            narration: 'Save this for later and follow for one clear breakdown every day.',
            visual:
              closing.visual.type === 'closing_cta'
                ? { ...closing.visual, text: ['Save & follow', 'New explainers daily'] }
                : closing.visual,
          },
        ],
      },
    };
  }

  // Specific scene N
  const sceneMatch = lower.match(/scene\s+(\d+)/);
  const chosen = sceneMatch
    ? scenes[Number(sceneMatch[1]) - 1]
    : (scenes.find((s) => s.role === 'body' && s.visual.type === 'big_statement') ??
      scenes.find((s) => s.role === 'body') ??
      hook);

  if (chosen) {
    const note = instruction.trim().replace(/\s+/g, ' ').slice(0, 120);
    // Append rather than replace so any existing item cue words stay verbatim in narration.
    const nextNarration = `${chosen.narration.replace(/\s+$/, '')} (${note})`.slice(0, 395);
    return {
      summary: `Applied your note to scene ${chosen.id} (offline stand-in).`,
      patch: { upsert: [{ ...chosen, narration: nextNarration }] },
    };
  }

  return {
    summary: 'No changes needed.',
    patch: {},
  };
}
