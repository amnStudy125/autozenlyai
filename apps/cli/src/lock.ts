import { closeSync, openSync, readFileSync, unlinkSync, writeSync } from 'node:fs';
import { join } from 'node:path';

/** projects/<slug>/.lock: a second run on the same project exits with a message. */
export function acquireLock(projectDir: string): () => void {
  const path = join(projectDir, '.lock');
  let fd: number;
  try {
    fd = openSync(path, 'wx');
  } catch {
    const pid = Number(readFileSync(path, 'utf8'));
    if (pid && isAlive(pid)) {
      throw new Error(
        `Another run (pid ${pid}) is working on this project. Wait for it to finish.`,
      );
    }
    // Stale lock from a crashed run.
    unlinkSync(path);
    fd = openSync(path, 'wx');
  }
  writeSync(fd, String(process.pid));
  closeSync(fd);
  return () => {
    try {
      unlinkSync(path);
    } catch {}
  };
}

/** pid of a live run holding the project's lock, or null. */
export function lockHolder(projectDir: string): number | null {
  try {
    const pid = Number(readFileSync(join(projectDir, '.lock'), 'utf8'));
    return pid && isAlive(pid) ? pid : null;
  } catch {
    return null;
  }
}

function isAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}
