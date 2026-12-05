import { StepError, type TTS } from '@autozenly/core';

/**
 * Wraps a TTS so a run can never send more than `cap` characters to the voice provider.
 * Every call counts before it is made, including retries and calls that time out, since a
 * timed-out request may already be billed. Over the cap it fails without retrying.
 */
export class CappedTTS implements TTS {
  private sent = 0;

  constructor(
    private readonly inner: TTS,
    private readonly cap: number,
  ) {
    if (inner.credits) this.credits = (signal) => inner.credits?.(signal) ?? Promise.resolve(null);
  }

  credits?: TTS['credits'];

  get charsSent(): number {
    return this.sent;
  }

  synthesize(...args: Parameters<TTS['synthesize']>): ReturnType<TTS['synthesize']> {
    const n = args[0].length;
    if (this.sent + n > this.cap) {
      return Promise.reject(
        new StepError(
          'VOICE_CAP',
          `Stopped before going over the live limit of ${this.cap} voice characters (${this.sent} already sent, ${n} more needed).`,
          false,
        ),
      );
    }
    this.sent += n;
    return this.inner.synthesize(...args);
  }
}

/** Reads AUTOZENLY_VOICE_CHAR_CAP; undefined when unset or not a positive number. */
export function voiceCharCap(v: string | undefined): number | undefined {
  const n = Number(v);
  return v && Number.isFinite(n) && n > 0 ? Math.floor(n) : undefined;
}
