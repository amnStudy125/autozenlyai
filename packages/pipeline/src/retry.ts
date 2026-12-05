import { StepError } from '@autozenly/core';

export function isRetryable(err: unknown): boolean {
  if (err instanceof StepError) return err.retryable;
  // Network resets and fetch failures are transient. Other TypeErrors are code bugs.
  if (err instanceof TypeError) return err.message === 'fetch failed' || err.cause !== undefined;
  return (err as { code?: string })?.code === 'ECONNRESET';
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Runs fn, retrying transient failures after each delay in `delaysMs`. */
export async function withRetry<T>(
  fn: (attempt: number) => Promise<T>,
  delaysMs: number[],
  onRetry?: (err: unknown, attempt: number) => void,
): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await fn(attempt);
    } catch (err) {
      const delay = delaysMs[attempt - 1];
      if (delay === undefined || !isRetryable(err)) throw err;
      onRetry?.(err, attempt);
      await sleep(delay);
    }
  }
}

/**
 * Runs fn with a timeout that fails as a retryable StepError. The signal passed to fn is aborted
 * on timeout, so the underlying request is cancelled and a retry can't be billed twice.
 */
export async function withTimeout<T>(
  fn: (signal: AbortSignal) => Promise<T>,
  ms: number,
  code: string,
): Promise<T> {
  const controller = new AbortController();
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      const err = new StepError(code, `timed out after ${ms / 1000}s`, true);
      controller.abort(err);
      reject(err);
    }, ms);
  });
  try {
    return await Promise.race([fn(controller.signal), timeout]);
  } finally {
    clearTimeout(timer);
  }
}
