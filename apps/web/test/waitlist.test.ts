import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { isValidEmail, saveWaitlistEmail } from '../lib/waitlist';

let tmpDir: string;
let prevFile: string | undefined;

beforeEach(() => {
  tmpDir = mkdtempSync(join(tmpdir(), 'az-waitlist-test-'));
  prevFile = process.env.AUTOZENLY_WAITLIST_FILE;
  process.env.AUTOZENLY_WAITLIST_FILE = join(tmpDir, 'waitlist.jsonl');
});

afterEach(() => {
  if (prevFile === undefined) delete process.env.AUTOZENLY_WAITLIST_FILE;
  else process.env.AUTOZENLY_WAITLIST_FILE = prevFile;
  rmSync(tmpDir, { recursive: true, force: true });
});

describe('isValidEmail', () => {
  it('accepts valid emails and rejects invalid ones', () => {
    expect(isValidEmail('aman@example.com')).toBe(true);
    expect(isValidEmail('  User+Beta@Sub.Domain.io ')).toBe(true);
    expect(isValidEmail('')).toBe(false);
    expect(isValidEmail('not-an-email')).toBe(false);
    expect(isValidEmail('a@b')).toBe(false);
    expect(isValidEmail(`${'a'.repeat(250)}@example.com`)).toBe(false);
  });
});

describe('saveWaitlistEmail', () => {
  it('saves normalized emails and deduplicates repeats', () => {
    const first = saveWaitlistEmail('  Aman@Example.COM ', 'homepage-cta');
    expect(first).toEqual({ email: 'aman@example.com', alreadyJoined: false });

    const second = saveWaitlistEmail('aman@example.com', 'homepage-cta');
    expect(second).toEqual({ email: 'aman@example.com', alreadyJoined: true });

    const lines = readFileSync(join(tmpDir, 'waitlist.jsonl'), 'utf8').trim().split('\n');
    expect(lines).toHaveLength(1);
    const saved = JSON.parse(lines[0] ?? '{}') as { email: string; source: string };
    expect(saved.email).toBe('aman@example.com');
    expect(saved.source).toBe('homepage-cta');
  });

  it('ignores malformed lines in existing waitlist file', () => {
    writeFileSync(join(tmpDir, 'waitlist.jsonl'), 'corrupt-line\n', 'utf8');
    const res = saveWaitlistEmail('new@example.com');
    expect(res.alreadyJoined).toBe(false);
  });
});
