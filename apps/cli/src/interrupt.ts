import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { FILES } from '@autozenly/pipeline';

/**
 * Marks any step still "running" in state.json as failed. Called synchronously on Ctrl-C or a
 * crash, so status never shows a step stuck in "running" after the process is gone.
 */
export function markRunningFailed(projectDir: string, code: string, message: string): void {
  const path = join(projectDir, FILES.state);
  if (!existsSync(path)) return;
  try {
    const state = JSON.parse(readFileSync(path, 'utf8')) as {
      steps: Record<string, { status: string; finishedAt?: string; error?: unknown }>;
    };
    let changed = false;
    for (const s of Object.values(state.steps)) {
      if (s.status !== 'running') continue;
      s.status = 'failed';
      s.finishedAt = new Date().toISOString();
      s.error = { code, message, retryable: true };
      changed = true;
    }
    if (!changed) return;
    writeFileSync(`${path}.tmp`, `${JSON.stringify(state, null, 2)}\n`);
    renameSync(`${path}.tmp`, path);
  } catch {
    // Best effort: the next run recovers either way.
  }
}

/** One-line reason for an unexpected error, without a stack trace. */
export function describe(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  return msg.split('\n')[0]?.slice(0, 300) || 'unknown error';
}
