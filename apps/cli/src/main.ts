#!/usr/bin/env -S npx tsx
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, extname, join, resolve } from 'node:path';
import { Settings, StepError, StepName } from '@autozenly/core';
import {
  DEFAULT_SETTINGS,
  ENABLED_TEMPLATES,
  FILES,
  InvalidFileError,
  ideas,
  loadState,
  make,
  ProjectInput,
  slugify,
  usageLine,
} from '@autozenly/pipeline';
import { Command, InvalidArgumentError, Option } from 'commander';
import pino from 'pino';
import { buildContext, projectLogger } from './context';
import { PROJECTS_DIR, ROOT, readEnv, requireKeys } from './env';
import { describe, markRunningFailed } from './interrupt';
import { acquireLock, lockHolder } from './lock';
import { reportMarkdown, runTestSet, scorecardMarkdown } from './test-set';

const program = new Command('autozenly').description('AutoZenly Phase 1 pipeline');

type SettingsOpts = {
  length?: string;
  tone?: string;
  level?: string;
  template?: string;
  voice?: string;
  music?: string;
  model?: string;
  language?: string;
  mascot?: string;
};

function withSettings(cmd: Command): Command {
  return cmd
    .addOption(new Option('--length <sec>', 'video length').choices(['30', '60', '90']))
    .addOption(new Option('--tone <tone>').choices(['simple', 'professional', 'fun']))
    .addOption(new Option('--level <level>').choices(['beginner', 'intermediate']))
    .addOption(
      new Option('--template <id>').choices([
        'clean-light',
        'bold-dark',
        'chalkboard',
        'flat-cartoon',
        'documentary',
        'auto',
      ]),
    )
    .option(
      '--voice <name>',
      'ElevenLabs voice name or id (the free Kokoro voice uses its own default voices)',
    )
    .addOption(
      new Option('--music <mood>').choices(['calm', 'upbeat', 'inspiring', 'tech', 'none']),
    )
    .option('--model <id>', 'ElevenLabs model id')
    .addOption(
      new Option(
        '--language <lang>',
        'video language (hinglish = Roman Hindi with English)',
      ).choices(['en', 'hi', 'hinglish']),
    )
    .addOption(
      new Option(
        '--mascot <on|off>',
        'show Zeni the mascot (default: on for flat-cartoon, off for the others)',
      ).choices(['on', 'off']),
    );
}

function buildSettings(o: SettingsOpts, envModel: string): Settings {
  const auto = o.template === 'auto';
  if (o.template && !auto && !(ENABLED_TEMPLATES as readonly string[]).includes(o.template)) {
    throw new Error(
      `The ${o.template} template isn't built yet. Available now: ${ENABLED_TEMPLATES.join(', ')}.`,
    );
  }
  return Settings.parse({
    ...DEFAULT_SETTINGS,
    voiceModel: envModel,
    ...(o.length && { lengthSec: Number(o.length) }),
    ...(o.tone && { tone: o.tone }),
    ...(o.level && { level: o.level }),
    ...(o.template && !auto && { templateId: o.template }),
    // "auto": the planner picks the style from the topic (templateId stays a placeholder).
    ...(auto && { styleAuto: true }),
    ...(o.voice && { voiceId: o.voice }),
    ...(o.music && { musicMood: o.music }),
    ...(o.model && { voiceModel: o.model }),
    ...(o.language && o.language !== 'en' && { language: o.language }),
    ...(o.mascot && { mascot: o.mascot === 'on' }),
  });
}

function uniqueSlug(base: string): string {
  let slug = base;
  for (let n = 2; existsSync(join(PROJECTS_DIR, slug)); n++) slug = `${base}-${n}`;
  return slug;
}

function projectDir(slug: string): string {
  const dir = join(PROJECTS_DIR, slug);
  if (!existsSync(join(dir, FILES.input))) {
    throw new Error(`No project "${slug}" in ${PROJECTS_DIR}. Create it with "new" first.`);
  }
  return dir;
}

function createProject(
  o: SettingsOpts & { topic?: string; notes?: string },
  envModel: string,
): string {
  if (!o.topic === !o.notes)
    throw new Error('Give exactly one of --topic "<text>" or --notes <file>.');
  const settings = buildSettings(o, envModel);
  const createdAt = new Date().toISOString();
  let input: ProjectInput;
  let base: string;
  if (o.topic) {
    const topic = o.topic.trim();
    if (topic.length < 3 || topic.length > 200) {
      throw new Error(`Topic must be 3–200 characters (got ${topic.length}).`);
    }
    input = { mode: 'topic', topic, settings, createdAt };
    base = slugify(topic);
  } else {
    // pnpm runs scripts from the package folder; resolve against where the user ran the command.
    const file = resolve(process.env.INIT_CWD ?? process.cwd(), o.notes as string);
    if (!['.txt', '.md'].includes(extname(file)))
      throw new Error('Notes must be a .txt or .md file.');
    const notes = readFileSync(file, 'utf8').trim();
    if (notes.length < 3 || notes.length > 8000) {
      throw new Error(`Notes must be 3–8,000 characters (got ${notes.length}).`);
    }
    const title = basename(file, extname(file));
    input = { mode: 'notes', notes, title, settings, createdAt };
    base = slugify(title);
  }
  const slug = uniqueSlug(base);
  const dir = join(PROJECTS_DIR, slug);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, FILES.input), `${JSON.stringify(ProjectInput.parse(input), null, 2)}\n`);
  return slug;
}

async function runPipeline(
  slug: string,
  opts: {
    until: StepName;
    force?: string[] | boolean;
    offline?: boolean;
    /** Project folder, when it isn't projects/<slug> (test-set projects live in projects/_test/). */
    dir?: string;
  },
): Promise<void> {
  const env = readEnv(Boolean(opts.offline));
  const order = StepName.options;
  const untilIdx = order.indexOf(opts.until);
  const dir = opts.dir ?? projectDir(slug);
  const force = new Set<StepName>(
    opts.force === true
      ? [opts.until]
      : ((opts.force || []) as string[]).map((s) => StepName.parse(s)),
  );
  // The planner key is only needed when there is no storyboard yet, or a re-plan was asked for.
  const needsPlan = force.has('plan') || !existsSync(join(dir, FILES.storyboard));
  requireKeys(env, {
    llm: needsPlan,
    tts: untilIdx >= 1,
    stt: untilIdx >= 2,
    images: untilIdx >= order.indexOf('images'),
  });
  const release = acquireLock(dir);
  const { log, file } = projectLogger(dir);
  const ctx = buildContext(env, dir, log);
  const t0 = Date.now();

  // Ctrl-C or a crash outside the normal error path: record it, free the lock, exit cleanly.
  let cleaned = false;
  const cleanup = (code: string, message: string) => {
    if (cleaned) return;
    cleaned = true;
    markRunningFailed(dir, code, message);
    release();
  };
  const onSignal = (sig: NodeJS.Signals) => {
    cleanup('INTERRUPTED', `stopped by ${sig}`);
    console.error(`\nstopped. Run the same command again to continue.\nlog: ${file}`);
    process.exit(130);
  };
  const onCrash = (err: unknown) => {
    const reason = describe(err);
    log.error({ err: String((err as Error)?.stack ?? err) }, 'crashed');
    cleanup('CRASHED', reason);
    console.error(`run failed: ${reason}\nlog: ${file}`);
    process.exit(1);
  };
  process.on('SIGINT', onSignal);
  process.on('SIGTERM', onSignal);
  process.on('uncaughtException', onCrash);
  process.on('unhandledRejection', onCrash);

  if (env.offline)
    console.log('offline mode: using stand-ins for the planner, ElevenLabs, Deepgram and pictures');
  else {
    if (needsPlan) {
      const model = env.llmProvider === 'openrouter' ? env.openrouterModel : env.geminiModel;
      console.log(`planner: ${env.llmProvider} (${model})`);
    }
    if (untilIdx >= order.indexOf('images')) {
      console.log(
        env.imageProvider === 'higgsfield'
          ? `pictures: higgsfield (${env.higgsfieldModel})`
          : 'pictures: from pictures/ folders only (add Higgsfield keys in .env for generated ones)',
      );
      if (env.imageKeyWarning) console.log(`warning: ${env.imageKeyWarning}`);
      console.log(
        env.pexelsKey
          ? 'stock photos (Documentary): pexels'
          : 'stock photos (Documentary): off, drawing placeholder cards (add PEXELS_API_KEY in .env)',
      );
    }
  }
  try {
    const res = await make(ctx, {
      slug,
      until: opts.until,
      force,
      onProgress: (step, msg) => console.log(`  ${step.padEnd(8)} ${msg}`),
    });
    console.log(`done in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
    if (res.used) console.log(`used this run: ${usageLine(res.used)}`);
    if (res.video) console.log(`video: ${join(dir, res.video)}`);
    if (res.thumbnail) console.log(`thumbnail: ${join(dir, res.thumbnail)}`);
    const u = res.state.usage;
    log.info({ usage: u, ms: Date.now() - t0 }, 'run finished');
  } finally {
    process.off('SIGINT', onSignal);
    process.off('SIGTERM', onSignal);
    process.off('uncaughtException', onCrash);
    process.off('unhandledRejection', onCrash);
    if (!cleaned) {
      cleaned = true;
      release();
    }
    console.log(`log: ${file}`);
  }
}

withSettings(
  program
    .command('new')
    .description('Create a project from a topic or a notes file')
    .option('--topic <text>', 'topic, 3–200 characters')
    .option('--notes <file>', '.txt or .md file, up to 8,000 characters')
    .option('--make', 'run the whole pipeline right after creating it')
    .option('--offline', 'use stand-ins instead of the AI APIs'),
).action(async (o) => {
  const env = readEnv(Boolean(o.offline));
  const slug = createProject(o, env.elevenModel);
  console.log(`created projects/${slug}/${FILES.input}`);
  if (o.make) await runPipeline(slug, { until: 'render', offline: o.offline });
});

for (const step of StepName.options) {
  program
    .command(step)
    .argument('<slug>')
    .description(
      step === 'render'
        ? 'Render the MP4 (earlier steps run only if their inputs changed)'
        : `Run the ${step} step`,
    )
    .option('--force', `ignore the cache for the ${step} step`)
    .option('--offline', 'use stand-ins instead of the AI APIs')
    .action((slug: string, o) =>
      runPipeline(slug, { until: step, force: o.force, offline: o.offline }),
    );
}

program
  .command('make')
  .argument('<slug>')
  .description('plan (if missing) → voice → timing → images → compose → render')
  .option('--force <steps...>', 'steps whose cache is ignored, e.g. --force voice render')
  .option('--offline', 'use stand-ins instead of the AI APIs')
  .action((slug: string, o) =>
    runPipeline(slug, { until: 'render', force: o.force, offline: o.offline }),
  );

program
  .command('ideas')
  .argument('<subject...>', 'a broad subject, e.g. personal finance')
  .description('Suggest 6 video ideas for a subject (one planner call)')
  .option('--offline', 'use the stand-in planner')
  .action(async (words: string[], o) => {
    const env = readEnv(Boolean(o.offline));
    requireKeys(env, { llm: true });
    const ctx = buildContext(env, ROOT, pino({ level: 'silent' }));
    const list = await ideas(ctx, words.join(' '));
    // Single-quoted for the shell, so a pasted command never runs anything in the text.
    const sq = (t: string) => `'${t.replace(/'/g, `'\\''`)}'`;
    list.forEach((idea, i) => {
      console.log(`${i + 1}. ${idea.topic}`);
      console.log(`   ${idea.angle}`);
      console.log(`   pnpm az new --topic ${sq(idea.topic)} --make`);
    });
  });

program
  .command('status')
  .argument('<slug>')
  .description("Show each step's state, last error and cached files")
  .action(async (slug: string) => {
    const dir = projectDir(slug);
    const { LocalStorage } = await import('@autozenly/adapters');
    const state = await loadState(
      { storage: new LocalStorage(dir) } as unknown as Parameters<typeof loadState>[0],
      slug,
    );
    console.log(`project ${slug}`);
    for (const step of StepName.options) {
      const s = state.steps[step];
      const when = s?.finishedAt ? `  ${s.finishedAt}` : '';
      // "running" with no live run behind it means the process was killed.
      const status =
        s?.status === 'running' && !lockHolder(dir) ? 'interrupted' : (s?.status ?? 'pending');
      console.log(`  ${step.padEnd(8)} ${status.padEnd(8)}${when}`);
      if (s?.error) console.log(`           ${s.error.code}: ${s.error.message}`);
      for (const w of s?.warnings ?? []) console.log(`           warning: ${w}`);
    }
    for (const r of state.renders) console.log(`  v${r.version}: ${r.video}`);
    const u = state.usage;
    console.log(
      `  usage: ${u.llmCalls} LLM calls, ${u.ttsChars} TTS chars, ${u.sttSec.toFixed(1)} s transcribed, ${u.images} pictures`,
    );
  });

program
  .command('test-set')
  .description(
    'Plan (or make) every topic in test/topics.json and run the automated quality checks',
  )
  .option('--compose', 'also voice and time each topic, adding video-length and caption checks')
  .option('--scorecard', 'render the 10 scorecard topics and write a sheet for the human review')
  .option('--only <ids...>', 'only these topic ids')
  .option('--limit <n>', 'only the first n topics', (v) => {
    if (!/^[1-9]\d*$/.test(v)) throw new InvalidArgumentError('Give a whole number of 1 or more.');
    return Number(v);
  })
  .option('--fresh', 'delete earlier test projects and start over')
  .option('--topics <file>', 'topics file', join(ROOT, 'test', 'topics.json'))
  .option('--offline', 'use stand-ins instead of the AI APIs')
  .action(async (o) => {
    const env = readEnv(Boolean(o.offline));
    const until = o.scorecard ? 'render' : o.compose ? 'compose' : 'plan';
    const when = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
    const results = await runTestSet({
      topicsFile: resolve(process.env.INIT_CWD ?? process.cwd(), o.topics),
      projectsDir: PROJECTS_DIR,
      until,
      only: o.only,
      limit: o.limit,
      scorecard: o.scorecard,
      fresh: o.fresh,
      offline: Boolean(o.offline),
      voiceModel: env.elevenModel,
      run: (slug, dir, step, force) =>
        runPipeline(slug, { until: step, force, offline: o.offline, dir }),
      log: (line) => console.log(line),
    });
    const dir = join(PROJECTS_DIR, '_reports');
    mkdirSync(dir, { recursive: true });
    const stamp = when.replace(/[:]/g, '-');
    const report = join(dir, `test-set-${stamp}.md`);
    writeFileSync(report, reportMarkdown(results, { until, offline: Boolean(o.offline), when }));
    writeFileSync(join(dir, `test-set-${stamp}.json`), `${JSON.stringify(results, null, 2)}\n`);
    console.log(`\nreport: ${report}`);
    if (o.scorecard) {
      const sheet = join(dir, `scorecard-${stamp}.md`);
      writeFileSync(sheet, scorecardMarkdown(results, when));
      console.log(`scorecard: ${sheet}`);
    }
    const bad = results.filter((r) => r.status === 'fail' || r.status === 'error').length;
    console.log(`${results.length - bad} of ${results.length} passed the checks`);
    if (bad) process.exitCode = 1;
  });

program
  .command('studio')
  .description('Open Remotion Studio to preview scenes')
  .action(() => {
    spawnSync('pnpm', ['--filter', '@autozenly/remotion', 'studio'], {
      stdio: 'inherit',
      cwd: ROOT,
    });
  });

program.parseAsync().catch((err: unknown) => {
  if (err instanceof InvalidFileError) console.error(err.message);
  else if (err instanceof StepError) console.error(`${err.code}: ${err.message}`);
  else console.error((err as Error).message ?? err);
  process.exitCode = 1;
});
