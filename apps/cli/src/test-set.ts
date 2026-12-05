import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { type RenderInput, Settings, type StepName } from '@autozenly/core';
import {
  checkRenderInput,
  checkStoryboard,
  DEFAULT_SETTINGS,
  FILES,
  type Finding,
  ProjectInput,
  parseFile,
  Storyboard,
  verdict,
} from '@autozenly/pipeline';
import { z } from 'zod';

export const TestTopics = z.object({
  about: z.string().optional(),
  topics: z
    .array(
      z.object({
        id: z.string().regex(/^[a-z0-9-]+$/),
        topic: z.string().min(3).max(200),
        scorecard: z.boolean().optional(),
        settings: Settings.partial().optional(),
      }),
    )
    .min(1)
    .superRefine((topics, ctx) => {
      const seen = new Set<string>();
      topics.forEach((t, i) => {
        if (seen.has(t.id)) {
          ctx.addIssue({
            code: 'custom',
            path: [i, 'id'],
            message: `duplicate topic id "${t.id}"`,
          });
        }
        seen.add(t.id);
      });
    }),
});

/**
 * Test projects live in projects/_test/<id>. `new` can never make that folder (slugify turns "_"
 * into "-"), so a test run can't overwrite or delete a real project.
 */
export const TEST_PROJECTS_SUBDIR = '_test';
export type TestTopic = z.infer<typeof TestTopics>['topics'][number];

export type TestSetOptions = {
  topicsFile: string;
  projectsDir: string;
  /** Last step to run: plan checks the storyboard; compose adds timing checks; render makes MP4s. */
  until: Extract<StepName, 'plan' | 'compose' | 'render'>;
  only?: string[];
  limit?: number;
  scorecard?: boolean;
  fresh?: boolean;
  /** Offline stand-in voice: no real pacing, so the video length check is skipped. */
  offline: boolean;
  voiceModel: string;
  run: (slug: string, dir: string, until: StepName, force: StepName[]) => Promise<void>;
  log: (line: string) => void;
};

export type TopicResult = {
  id: string;
  topic: string;
  slug: string;
  status: 'pass' | 'warn' | 'fail' | 'error';
  findings: Finding[];
  error?: string;
  scenes?: number;
  seconds?: number;
  video?: string;
};

export function selectTopics(
  all: TestTopic[],
  o: Pick<TestSetOptions, 'only' | 'limit' | 'scorecard'>,
) {
  let list = all;
  if (o.only?.length) {
    const unknown = o.only.filter((id) => !all.some((t) => t.id === id));
    if (unknown.length) throw new Error(`Unknown test topic id(s): ${unknown.join(', ')}`);
    list = list.filter((t) => o.only?.includes(t.id));
  }
  if (o.scorecard) list = list.filter((t) => t.scorecard);
  if (o.limit !== undefined) list = list.slice(0, o.limit);
  return list;
}

/** Writes the project's input.json; returns true when it changed, so the plan must be redone. */
function prepareProject(dir: string, t: TestTopic, voiceModel: string, fresh: boolean): boolean {
  if (fresh) rmSync(dir, { recursive: true, force: true });
  const settings = Settings.parse({ ...DEFAULT_SETTINGS, voiceModel, ...t.settings });
  const file = join(dir, FILES.input);
  if (existsSync(file)) {
    const old = parseFile(FILES.input, readFileSync(file, 'utf8'), ProjectInput);
    if (
      old.mode === 'topic' &&
      old.topic === t.topic &&
      JSON.stringify(old.settings) === JSON.stringify(settings)
    ) {
      return false;
    }
  }
  mkdirSync(dir, { recursive: true });
  const input: ProjectInput = {
    mode: 'topic',
    topic: t.topic,
    settings,
    createdAt: new Date().toISOString(),
  };
  writeFileSync(file, `${JSON.stringify(input, null, 2)}\n`);
  return existsSync(join(dir, FILES.storyboard));
}

export async function runTestSet(o: TestSetOptions): Promise<TopicResult[]> {
  const set = parseFile(o.topicsFile, readFileSync(o.topicsFile, 'utf8'), TestTopics);
  const topics = selectTopics(set.topics, o);
  const results: TopicResult[] = [];
  for (const [i, t] of topics.entries()) {
    const slug = `test-${t.id}`;
    const dir = join(o.projectsDir, TEST_PROJECTS_SUBDIR, t.id);
    o.log(`\n[${i + 1}/${topics.length}] ${t.id}: ${t.topic}`);
    const r: TopicResult = { id: t.id, topic: t.topic, slug, status: 'pass', findings: [] };
    try {
      const changed = prepareProject(dir, t, o.voiceModel, Boolean(o.fresh));
      await o.run(slug, dir, o.until, changed ? ['plan'] : []);
      const sb = parseFile(
        FILES.storyboard,
        readFileSync(join(dir, FILES.storyboard), 'utf8'),
        Storyboard,
      );
      r.scenes = sb.scenes.length;
      // The offline planner returns one fixed sample, so its length says nothing about the topic.
      r.findings.push(...checkStoryboard(sb, { checkLength: !o.offline }));
      if (o.until !== 'plan') {
        const ri = JSON.parse(readFileSync(join(dir, FILES.renderInput), 'utf8')) as RenderInput;
        r.seconds = ri.totalFrames / ri.fps;
        r.findings.push(...checkRenderInput(ri, sb, { voiced: !o.offline }));
      }
      if (o.until === 'render') {
        const state = JSON.parse(readFileSync(join(dir, FILES.state), 'utf8')) as {
          renders: { video: string }[];
        };
        const last = state.renders.at(-1);
        if (last) r.video = join(dir, last.video);
      }
      r.status = verdict(r.findings);
    } catch (err) {
      r.status = 'error';
      r.error = (err as Error).message.split('\n')[0];
    }
    o.log(
      `  → ${r.status}${r.findings.length ? ` (${r.findings.length} finding(s))` : ''}${r.error ? `: ${r.error}` : ''}`,
    );
    results.push(r);
  }
  return results;
}

const cell = (s: string) => s.replace(/\|/g, '\\|').replace(/\n/g, ' ');

export function reportMarkdown(
  results: TopicResult[],
  o: { until: string; offline: boolean; when: string },
): string {
  const count = (s: TopicResult['status']) => results.filter((r) => r.status === s).length;
  const lines = [
    `# Test set run, ${o.when}`,
    '',
    `Steps run: up to ${o.until}${o.offline ? ' (offline stand-ins: the plan is a fixed sample, so the length checks are skipped and the rest say little)' : ''}.`,
    '',
    `**${count('pass')} pass, ${count('warn')} with warnings, ${count('fail')} fail, ${count('error')} error** out of ${results.length}.`,
    '',
    '| Topic | Result | Scenes | Length | Findings |',
    '|---|---|---|---|---|',
    ...results.map((r) => {
      const f = r.error
        ? cell(r.error)
        : r.findings
            .map((x) => `${x.severity === 'fail' ? '❌' : '⚠️'} ${cell(x.message)}`)
            .join('<br>');
      return `| ${r.id} | ${r.status} | ${r.scenes ?? ''} | ${r.seconds !== undefined ? `${r.seconds.toFixed(1)} s` : ''} | ${f} |`;
    }),
    '',
  ];
  return lines.join('\n');
}

/** A sheet for the person watching the videos: Gate 1 asks for 8 of 10 "would post". */
export function scorecardMarkdown(results: TopicResult[], when: string): string {
  return [
    `# Scorecard, ${when}`,
    '',
    'Watch each video and fill in the last two columns. Gate 1 passes at 8 of 10 "yes" with no edits.',
    '',
    '| Topic | Video | Checks | Would post? (yes/no) | Notes |',
    '|---|---|---|---|---|',
    ...results.map(
      (r) =>
        `| ${cell(r.topic)} | ${cell(r.video ?? r.error ?? 'not rendered')} | ${r.status} |  |  |`,
    ),
    '',
    '**Total "yes": __ / 10**',
    '',
  ].join('\n');
}
