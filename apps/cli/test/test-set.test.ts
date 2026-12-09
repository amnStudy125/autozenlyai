import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ENABLED_TEMPLATES } from '@autozenly/pipeline';
import { describe, expect, it } from 'vitest';
import {
  reportMarkdown,
  runTestSet,
  scorecardMarkdown,
  selectTopics,
  TestTopics,
  type TopicResult,
} from '../src/test-set';

const file = join(__dirname, '..', '..', '..', 'test', 'topics.json');
const set = TestTopics.parse(JSON.parse(readFileSync(file, 'utf8')));

describe('test/topics.json', () => {
  it('has 32 topics with unique ids, 10 of them on the scorecard', () => {
    expect(set.topics).toHaveLength(32);
    expect(new Set(set.topics.map((t) => t.id)).size).toBe(32);
    expect(set.topics.filter((t) => t.scorecard)).toHaveLength(10);
  });

  it('uses only templates that are built, and covers every length and template', () => {
    const templates = new Set(set.topics.map((t) => t.settings?.templateId ?? 'clean-light'));
    for (const id of templates) expect(ENABLED_TEMPLATES).toContain(id);
    expect(templates.size).toBe(ENABLED_TEMPLATES.length);
    expect(new Set(set.topics.map((t) => t.settings?.lengthSec ?? 60))).toEqual(
      new Set([30, 60, 90]),
    );
  });
});

describe('TestTopics', () => {
  it('rejects duplicate ids', () => {
    const r = TestTopics.safeParse({
      topics: [
        { id: 'dup', topic: 'First topic' },
        { id: 'dup', topic: 'Second topic' },
      ],
    });
    expect(r.success).toBe(false);
    expect(JSON.stringify(r.error?.issues)).toContain('duplicate topic id \\"dup\\"');
  });
});

describe('runTestSet', () => {
  it('keeps test projects in projects/_test, away from real projects', async () => {
    const root = mkdtempSync(join(tmpdir(), 'az-testset-'));
    try {
      // A real project that `new --topic "Test: sleep"` would make.
      mkdirSync(join(root, 'test-sleep'));
      writeFileSync(join(root, 'test-sleep', 'mine.txt'), 'keep me');
      const topics = join(root, 'topics.json');
      writeFileSync(
        topics,
        JSON.stringify({ topics: [{ id: 'sleep', topic: 'How sleep works' }] }),
      );
      const dirs: string[] = [];
      const results = await runTestSet({
        topicsFile: topics,
        projectsDir: root,
        until: 'plan',
        fresh: true,
        offline: true,
        voiceModel: 'm',
        run: async (_slug, dir) => {
          dirs.push(dir);
          throw new Error('stop here');
        },
        log: () => {},
      });
      expect(dirs).toEqual([join(root, '_test', 'sleep')]);
      expect(results[0]?.status).toBe('error');
      expect(readFileSync(join(root, 'test-sleep', 'mine.txt'), 'utf8')).toBe('keep me');
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});

describe('selectTopics', () => {
  it('filters by id, scorecard and limit', () => {
    expect(selectTopics(set.topics, { only: ['tides', 'gps'] }).map((t) => t.id)).toEqual([
      'tides',
      'gps',
    ]);
    expect(selectTopics(set.topics, { scorecard: true })).toHaveLength(10);
    expect(selectTopics(set.topics, { limit: 3 })).toHaveLength(3);
    expect(() => selectTopics(set.topics, { only: ['nope'] })).toThrow(
      /Unknown test topic id\(s\): nope/,
    );
  });
});

describe('reports', () => {
  const results: TopicResult[] = [
    {
      id: 'a',
      topic: 'A | B',
      slug: 'test-a',
      status: 'warn',
      scenes: 6,
      seconds: 58.2,
      findings: [{ check: 'hook', severity: 'warn', message: 'slow | hook' }],
    },
    { id: 'b', topic: 'B', slug: 'test-b', status: 'error', findings: [], error: 'no key' },
  ];
  it('summarises results in a table with pipes escaped', () => {
    const md = reportMarkdown(results, { until: 'compose', offline: false, when: 'now' });
    expect(md).toContain('**0 pass, 1 with warnings, 0 fail, 1 error** out of 2.');
    expect(md).toContain('| a | warn | 6 | 58.2 s | ⚠️ slow \\| hook |');
    expect(md).toContain('| b | error |  |  | no key |');
  });
  it('makes a scorecard sheet with blank verdict columns', () => {
    const md = scorecardMarkdown(results, 'now');
    expect(md).toContain('| A \\| B | not rendered | warn |  |  |');
    expect(md).toContain('**Total "yes": __ / 10**');
  });
});
