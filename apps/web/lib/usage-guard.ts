import {
  LIVE_LIMIT_UNAVAILABLE,
  LIVE_LIMIT_UNAVAILABLE_MESSAGE,
  PLAN_LIMIT_UNAVAILABLE,
  PLAN_LIMIT_UNAVAILABLE_MESSAGE,
  type Slot,
  takeLiveVideo,
  takePlan,
  type UsageStore,
  usageStore,
} from './live-limit';
import { database, dbEnabled } from './projects-db';

/**
 * The daily caps as the API routes use them: a slot, or the error response to return
 * (503 when the limit can't be checked, 429 when it is used up).
 */

function fail(status: number, code: string, message: string): Response {
  return Response.json({ error: { code, message } }, { status });
}

async function storeOrError(
  route: string,
  unavailable: { code: string; message: string },
): Promise<{ store: UsageStore } | { response: Response }> {
  let store: UsageStore | null;
  try {
    store = usageStore(dbEnabled() ? await database() : null);
  } catch (err) {
    console.error(
      `[${route}] could not reach the database for the daily limit:`,
      err instanceof Error ? err.message : err,
    );
    return {
      response: fail(
        503,
        'DB_UNAVAILABLE',
        'Could not check your daily limit. Try again in a minute.',
      ),
    };
  }
  if (!store) {
    console.error(`[${route}] refused: no database to count the daily limit (MONGODB_URI).`);
    return { response: fail(503, unavailable.code, unavailable.message) };
  }
  return { store };
}

async function take(
  route: string,
  unavailable: { code: string; message: string },
  limitCode: string,
  taker: (store: UsageStore) => Promise<Slot>,
): Promise<{ slot: Extract<Slot, { ok: true }> } | { response: Response }> {
  const got = await storeOrError(route, unavailable);
  if ('response' in got) return got;
  let slot: Slot;
  try {
    slot = await taker(got.store);
  } catch (err) {
    console.error(
      `[${route}] could not check the daily limit:`,
      err instanceof Error ? err.message : err,
    );
    return {
      response: fail(
        503,
        'DB_UNAVAILABLE',
        'Could not check your daily limit. Try again in a minute.',
      ),
    };
  }
  if (!slot.ok) return { response: fail(429, limitCode, slot.message) };
  return { slot };
}

/** One of today's live videos for the user, or the response to return. */
export function takeLiveVideoSlot(route: string, userId: string) {
  return take(
    route,
    { code: LIVE_LIMIT_UNAVAILABLE, message: LIVE_LIMIT_UNAVAILABLE_MESSAGE },
    'LIVE_DAILY_LIMIT',
    (store) => takeLiveVideo(store, userId),
  );
}

/** One of today's live script requests (plan or revise) for the user, or the response to return. */
export function takePlanSlot(route: string, userId: string) {
  return take(
    route,
    { code: PLAN_LIMIT_UNAVAILABLE, message: PLAN_LIMIT_UNAVAILABLE_MESSAGE },
    'PLAN_DAILY_LIMIT',
    (store) => takePlan(store, userId),
  );
}
