import {
  type Context,
  contentHash,
  type PhotoCredit,
  pictureSource,
  type RenderInput,
  type SceneTiming,
  StepError,
  type StepName,
  usesPictures,
} from '@autozenly/core';
import { compose } from './compose';
import {
  appendUsage,
  type CreditCheck,
  checkVoiceCredits,
  creditLine,
  isEmpty,
  type Usage,
  usageDelta,
} from './credits';
import { chooseMusic } from './music/select';
import {
  CaptionOverridesFile,
  emptyState,
  FILES,
  ProjectInput,
  ProjectState,
  parseFile,
  Storyboard,
} from './project';
import { ENABLED_TEMPLATES, ENABLED_VISUALS, PLAN_PROMPT_VERSION } from './prompts';
import { imageHash, imageScene, photoCreditLine, providedPicture } from './steps/images';
import { plan } from './steps/plan';
import { timeScene } from './steps/timing';
import { type VoiceMeta, voiceMetaKey, voiceScene, voiceText } from './steps/voice';

export type MakeOptions = {
  slug: string;
  /** Run only up to this step (inclusive). */
  until?: StepName;
  /** Steps whose cache is ignored. */
  force?: Set<StepName>;
  voiceConcurrency?: number;
  imageConcurrency?: number;
  onProgress?: (step: StepName, message: string) => void;
};

export type MakeResult = {
  state: ProjectState;
  video?: string;
  thumbnail?: string;
  /** What this run used (planner calls, voice characters, transcription, pictures). */
  used?: Usage;
};

const ORDER: StepName[] = ['plan', 'voice', 'timing', 'images', 'compose', 'render'];
const enc = new TextEncoder();
const dec = new TextDecoder();

async function readText(ctx: Context, key: string): Promise<string | null> {
  const b = await ctx.storage.get(key);
  return b ? dec.decode(b) : null;
}

async function writeJson(ctx: Context, key: string, value: unknown): Promise<void> {
  await ctx.storage.put(key, enc.encode(`${JSON.stringify(value, null, 2)}\n`), 'application/json');
}

/** Runs async tasks with at most `limit` in flight (ElevenLabs free plan allows 2). */
async function mapLimit<T, R>(items: T[], limit: number, fn: (t: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i] as T);
    }
  });
  await Promise.all(workers);
  return out;
}

export async function loadState(ctx: Context, slug: string): Promise<ProjectState> {
  const text = await readText(ctx, FILES.state);
  return text ? parseFile(FILES.state, text, ProjectState) : emptyState(slug);
}

/**
 * plan (if missing) → voice → timing → images → compose → render. Each step skips work whose input hash
 * matches a stored output, records its state, and can be re-run alone.
 */
export async function make(ctx: Context, opts: MakeOptions): Promise<MakeResult> {
  const state = await loadState(ctx, opts.slug);
  const before = { ...state.usage };
  const info: RunInfo = {};
  let outcome: 'done' | 'failed' = 'failed';
  try {
    const res = await makeSteps(ctx, opts, state, info);
    outcome = 'done';
    return { ...res, used: usageDelta(before, state.usage) };
  } finally {
    // One line per run that spent anything, failed runs included, so the totals add up.
    const used = usageDelta(before, state.usage);
    if (!isEmpty(used)) {
      const c = info.voiceCredits;
      await appendUsage(ctx, {
        at: ctx.clock.now().toISOString(),
        slug: opts.slug,
        outcome,
        used,
        ...(c
          ? {
              voiceCredits: {
                leftBefore: c.left,
                limit: c.limit,
                ...(c.resetsAt ? { resetsAt: c.resetsAt } : {}),
              },
            }
          : {}),
      }).catch((err) => ctx.log.warn({ err: String(err) }, 'could not write usage log'));
    }
  }
}

type RunInfo = { voiceCredits?: CreditCheck };

async function makeSteps(
  ctx: Context,
  opts: MakeOptions,
  state: ProjectState,
  info: RunInfo,
): Promise<MakeResult> {
  const force = opts.force ?? new Set<StepName>();
  const stopAfter = ORDER.indexOf(opts.until ?? 'render');
  const progress = (step: StepName, msg: string) => {
    ctx.log.info({ step }, msg);
    opts.onProgress?.(step, msg);
  };

  const run = async <T>(
    step: StepName,
    fn: () => Promise<{ value: T; hash?: string; outputs?: string[]; warnings?: string[] }>,
  ) => {
    const startedAt = ctx.clock.now().toISOString();
    state.steps[step] = { status: 'running', startedAt };
    await writeJson(ctx, FILES.state, state);
    try {
      const { value, hash, outputs, warnings } = await fn();
      state.steps[step] = {
        status: 'done',
        startedAt,
        finishedAt: ctx.clock.now().toISOString(),
        ...(hash ? { inputHash: hash } : {}),
        ...(outputs ? { outputs } : {}),
        ...(warnings?.length ? { warnings } : {}),
      };
      await writeJson(ctx, FILES.state, state);
      return value;
    } catch (err) {
      const e =
        err instanceof StepError
          ? err.toJSON()
          : { code: 'UNEXPECTED', message: (err as Error).message, retryable: false };
      state.steps[step] = {
        status: 'failed',
        startedAt,
        finishedAt: ctx.clock.now().toISOString(),
        error: e,
      };
      await writeJson(ctx, FILES.state, state);
      throw err;
    }
  };

  const inputText = await readText(ctx, FILES.input);
  if (!inputText) throw new Error(`${FILES.input} not found. Create the project with "new" first.`);
  const input = parseFile(FILES.input, inputText, ProjectInput);

  // 1. Plan
  const recordedPlanHash = state.steps.plan?.inputHash; // run() resets the step's state
  const storyboard = await run('plan', async () => {
    const existing = await readText(ctx, FILES.storyboard);
    const hash = contentHash({ input, prompt: PLAN_PROMPT_VERSION, model: ctx.llm.modelId });
    if (existing && !force.has('plan')) {
      // Keep hand edits: never re-plan silently, but say when input.json has moved on.
      const recorded = recordedPlanHash;
      const warnings: string[] = [];
      if (recorded && recorded !== hash) {
        warnings.push(
          'input.json or the planner changed after the storyboard was written; run "plan --force" to re-plan',
        );
        progress('plan', `warning: ${warnings[0]}`);
      } else {
        progress('plan', 'storyboard.json exists, using it');
      }
      return {
        value: parseFile(FILES.storyboard, existing, Storyboard),
        hash: recorded ?? hash,
        outputs: [FILES.storyboard],
        warnings,
      };
    }
    progress('plan', 'writing storyboard');
    const planInput =
      input.mode === 'topic'
        ? ({ mode: 'topic', topic: input.topic } as const)
        : ({ mode: 'notes', notes: input.notes } as const);
    const sb = await plan(ctx, planInput, input.settings, { enabledVisuals: ENABLED_VISUALS });
    state.usage.llmCalls += 1;
    await writeJson(ctx, FILES.storyboard, sb);
    return { value: sb, hash, outputs: [FILES.storyboard] };
  });
  if (stopAfter < 1) return { state };

  // Caption spelling fixes live in their own file so the storyboard stays clean.
  const overridesText = await readText(ctx, FILES.overrides);
  if (overridesText) {
    storyboard.captionOverrides = parseFile(FILES.overrides, overridesText, CaptionOverridesFile);
  }

  // 2. Voice
  const voices = await run('voice', async () => {
    if (force.has('voice')) {
      for (const s of storyboard.scenes) {
        await ctx.storage.delete(voiceMetaKey(s, storyboard.settings, ctx.tts.providerId));
      }
    }
    const warnings: string[] = [];
    let needed = 0;
    for (const s of storyboard.scenes) {
      if (!(await ctx.storage.exists(voiceMetaKey(s, storyboard.settings, ctx.tts.providerId)))) {
        needed += voiceText(s).length;
      }
    }
    const credits = await checkVoiceCredits(ctx, needed);
    if (credits) {
      info.voiceCredits = credits;
      progress('voice', creditLine(credits));
      if (credits.warning) {
        warnings.push(credits.warning);
        progress('voice', `warning: ${credits.warning}`);
      }
    }
    let made = 0;
    const metas = await mapLimit(storyboard.scenes, opts.voiceConcurrency ?? 2, async (scene) => {
      const { meta, skipped, chars } = await voiceScene(ctx, scene, storyboard.settings);
      if (!skipped) {
        made++;
        state.usage.ttsChars += chars;
        progress('voice', `voiced ${scene.id}`);
      }
      return meta;
    });
    progress('voice', `${made} scene(s) voiced, ${metas.length - made} cached`);
    return { value: metas, outputs: metas.map((m) => m.audioKey), warnings };
  });
  if (stopAfter < 2) return { state };

  // 3. Timing
  const timings = await run('timing', async () => {
    const map = new Map<string, SceneTiming>();
    let made = 0;
    let fromText = 0;
    const estimated: string[] = [];
    for (const [i, scene] of storyboard.scenes.entries()) {
      const voice = voices[i] as VoiceMeta;
      const res = await timeScene(ctx, scene, voice, force.has('timing'), {
        language: storyboard.settings.language ?? 'en',
      });
      if (!res.skipped && res.estimated) fromText++;
      else if (!res.skipped && !res.fallback) {
        made++;
        state.usage.sttSec += voice.durationMs / 1000;
      }
      if (res.fallback) estimated.push(scene.id);
      map.set(scene.id, res.timing);
    }
    progress(
      'timing',
      fromText
        ? `${fromText} scene(s) timed from the text (free), ${storyboard.scenes.length - fromText} cached`
        : `${made} scene(s) transcribed, ${storyboard.scenes.length - made - estimated.length} cached, ${estimated.length} estimated`,
    );
    const warnings: string[] = [];
    if (estimated.length) {
      warnings.push(
        `transcription failed for ${estimated.join(', ')}; captions use estimated timing and will be retried next run`,
      );
    }
    for (const o of storyboard.captionOverrides) {
      const sceneTiming = map.get(o.sceneId);
      if (!sceneTiming) {
        warnings.push(`caption override for ${o.sceneId} ignored: there is no scene ${o.sceneId}`);
        continue;
      }
      const count = sceneTiming.words.length;
      if (o.wordIndex >= count) {
        warnings.push(
          `caption override for ${o.sceneId} word ${o.wordIndex} ignored: the scene has ${count} words`,
        );
      }
    }
    for (const w of warnings) progress('timing', `warning: ${w}`);
    return { value: map, warnings };
  });
  if (stopAfter < 3) return { state };

  // 4. Images: a background picture per scene, from the project's pictures/ folder first, then
  // the image source. A scene whose picture fails keeps the plain template background, so a
  // provider problem never stops the video.
  // Credit lines for stock photos, by scene id (shown on the photo, kept in photo-credits.json).
  const credits = new Map<string, string>();
  const images = await run('images', async () => {
    const map = new Map<string, string>();
    // Styles that draw their own backgrounds (Flat Cartoon) never make or pay for pictures,
    // however the run was started (editor, API or CLI).
    if (!usesPictures(storyboard.settings.templateId)) {
      progress('images', 'skipped: this style draws its own backgrounds, so no pictures are made');
      return { value: map, outputs: [] };
    }
    // Documentary takes stock photos only (no AI pictures); without a stock source it draws
    // placeholder cards. Other styles use the AI image source.
    const pictureFrom = pictureSource(storyboard.settings.templateId);
    const gen = pictureFrom === 'stock' ? ctx.stock : ctx.images;
    const creditList: (PhotoCredit & { sceneId: string })[] = [];
    let fromFolder = 0;
    let made = 0;
    const failed: string[] = [];
    const invalid: string[] = [];
    if (gen && force.has('images')) {
      for (const s of storyboard.scenes) {
        await ctx.storage.delete(`images/${s.id}-${imageHash(s, gen)}.json`);
      }
    }
    await mapLimit(storyboard.scenes, opts.imageConcurrency ?? 2, async (scene) => {
      const provided = await providedPicture(ctx, scene);
      if (provided && 'key' in provided) {
        map.set(scene.id, provided.key);
        fromFolder++;
        return;
      }
      // A broken file in pictures/ falls through to the image source, or the plain background.
      if (provided) invalid.push(provided.invalid);
      if (!gen) return;
      try {
        const { meta, skipped } = await imageScene(ctx, gen, scene, force.has('images'));
        map.set(scene.id, meta.imageKey);
        if (meta.credit) {
          credits.set(scene.id, photoCreditLine(meta.credit));
          creditList.push({ sceneId: scene.id, ...meta.credit });
        }
        if (!skipped) {
          made++;
          state.usage.images += 1;
          progress('images', `made ${scene.id}`);
        }
      } catch (err) {
        failed.push(scene.id);
        const reason = err instanceof StepError ? `${err.code}: ${err.message}` : String(err);
        ctx.log.warn({ step: 'images', sceneId: scene.id, err: reason }, 'image failed');
      }
    });
    const cached = map.size - made - fromFolder;
    const source = gen ? ` (${gen.modelId})` : '';
    const placeholders = pictureFrom === 'stock' && !gen;
    progress(
      'images',
      map.size || failed.length
        ? `${fromFolder} from pictures/, ${made} made, ${cached} cached, ${failed.length} failed${source}`
        : placeholders
          ? 'no stock-photo source (add PEXELS_API_KEY in .env), drawing placeholder cards'
          : 'no pictures/ folder and no image source set, using plain backgrounds',
    );
    const warnings: string[] = [];
    if (invalid.length) {
      invalid.sort();
      warnings.push(`skipped broken picture file(s): ${invalid.join(', ')}`);
    }
    if (failed.length) {
      failed.sort();
      warnings.push(
        `no picture for ${failed.join(', ')}; those scenes use the plain background and will be retried next run (details in the log)`,
      );
    }
    if (creditList.length) {
      creditList.sort((x, y) => x.sceneId.localeCompare(y.sceneId));
      await writeJson(ctx, FILES.photoCredits, creditList);
    }
    if (placeholders && map.size && map.size < storyboard.scenes.length) {
      progress(
        'images',
        'no stock-photo source (add PEXELS_API_KEY in .env), other scenes get placeholder cards',
      );
    }
    for (const w of warnings) progress('images', `warning: ${w}`);
    return { value: map, outputs: [...map.values()], warnings };
  });
  if (stopAfter < 4) return { state };

  // 5. Compose (and pick the background music)
  const { renderInput, composeHash } = await run('compose', async () => {
    const warnings: string[] = [];
    const silent = compose(storyboard, timings, { images, credits });
    const music = await chooseMusic(
      ctx,
      opts.slug,
      storyboard.settings.musicMood,
      silent.totalFrames / silent.fps,
    );
    if (music) {
      progress('compose', `music: ${music.source}`);
      warnings.push(...music.warnings);
    } else progress('compose', 'music: off');
    const ri = music
      ? compose(storyboard, timings, { images, credits, music: { trackKey: music.trackKey } })
      : silent;
    const hash = contentHash(ri);
    await writeJson(ctx, FILES.renderInput, ri);
    const sec = ri.totalFrames / ri.fps;
    progress('compose', `${ri.scenes.length} scenes, ${sec.toFixed(1)} s`);
    const target = storyboard.settings.lengthSec;
    if (Math.abs(sec - target) > target * 0.25) {
      warnings.push(
        `video is ${sec.toFixed(0)} s, target was ${target} s; shorten or lengthen narration, or re-plan`,
      );
    }
    const tpl = storyboard.settings.templateId;
    if (!(ENABLED_TEMPLATES as readonly string[]).includes(tpl)) {
      warnings.push(`template "${tpl}" isn't built yet; rendering with clean-light`);
    }
    for (const w of warnings) progress('compose', `warning: ${w}`);
    return {
      value: { renderInput: ri as RenderInput, composeHash: hash },
      hash,
      outputs: music ? [FILES.renderInput, music.trackKey] : [FILES.renderInput],
      warnings,
    };
  });
  if (stopAfter < 5) return { state };

  // 6. Render
  return run<MakeResult>('render', async () => {
    const rendererKey = ctx.renderer.cacheKey;
    const last = state.renders.at(-1);
    const same = last && last.composeHash === composeHash && last.rendererKey === rendererKey;
    if (last && same && !force.has('render')) {
      const exists = await ctx.storage.exists(last.video);
      if (exists) {
        progress('render', `unchanged since v${last.version}, skipping`);
        return { value: { state, video: last.video }, hash: composeHash, outputs: [last.video] };
      }
    }
    const version = (last?.version ?? 0) + 1;
    const videoKey = `output/${opts.slug}-v${version}.mp4`;
    const thumbKey = `output/${opts.slug}-v${version}.jpg`;
    progress('render', `rendering v${version}`);
    let lastPct = -1;
    const result = await ctx.renderer.render(renderInput, { videoKey, thumbKey }, (p) => {
      const pct = Math.floor(p * 10) * 10;
      if (pct !== lastPct) {
        lastPct = pct;
        progress('render', `${pct}%`);
      }
    });
    state.renders.push({
      version,
      composeHash,
      ...(rendererKey ? { rendererKey } : {}),
      video: result.videoKey,
      ...(result.thumbKey ? { thumbnail: result.thumbKey } : {}),
    });
    const warnings = result.thumbKey ? [] : ['thumbnail failed; the video rendered fine'];
    return {
      value: {
        state,
        video: result.videoKey,
        ...(result.thumbKey ? { thumbnail: result.thumbKey } : {}),
      },
      hash: composeHash,
      outputs: result.thumbKey ? [result.videoKey, result.thumbKey] : [result.videoKey],
      warnings,
    };
  });
}
