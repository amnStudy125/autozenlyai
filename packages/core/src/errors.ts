/** Error codes recorded on a failed step, e.g. PLAN_INVALID or DEEPGRAM_TIMEOUT. */
export type StepErrorCode = string;

export class StepError extends Error {
  readonly code: StepErrorCode;
  /** Transient errors (HTTP 429, 5xx, timeouts, network resets) are retried. */
  readonly retryable: boolean;

  constructor(code: StepErrorCode, message: string, retryable: boolean) {
    super(message);
    this.name = 'StepError';
    this.code = code;
    this.retryable = retryable;
  }

  toJSON() {
    return { code: this.code, message: this.message, retryable: this.retryable };
  }
}

/** The LLM returned text that is not valid JSON or does not match the schema. */
export class LLMOutputError extends StepError {
  readonly raw: string;
  readonly issues: string;

  constructor(raw: string, issues: string) {
    super('LLM_OUTPUT_INVALID', `LLM output failed validation: ${issues.slice(0, 500)}`, false);
    this.name = 'LLMOutputError';
    this.raw = raw;
    this.issues = issues;
  }
}
