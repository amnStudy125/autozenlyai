import { FakeLLM, FakeTranscriber, FakeTTS } from '@autozenly/adapters/fakes';
import type { Context, Logger, Renderer, Storage } from '@autozenly/core';

/** The plan step only reads `llm` and `log`; the other adapters are harmless stubs. */
const logger: Logger = {
  info: (obj) => console.info('[plan]', obj),
  warn: (obj) => console.warn('[plan]', obj),
  error: (obj) => console.error('[plan]', obj),
};

const storage: Storage = {
  put: async () => {
    throw new Error('storage is not used by the plan step');
  },
  get: async () => null,
  exists: async () => false,
  signedUrl: async () => {
    throw new Error('storage is not used by the plan step');
  },
  delete: async () => {},
};

const renderer: Renderer = {
  render: async () => {
    throw new Error('renderer is not used by the plan step');
  },
};

/** An offline pipeline context so the web route runs the real plan step without API keys. */
export function offlineContext(): Context {
  return {
    llm: new FakeLLM(),
    tts: new FakeTTS(),
    stt: new FakeTranscriber(),
    storage,
    renderer,
    repo: { projects: null, jobs: null, assets: null },
    log: logger,
    clock: { now: () => new Date() },
  };
}
