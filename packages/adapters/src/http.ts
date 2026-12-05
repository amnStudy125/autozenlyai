import { StepError } from '@autozenly/core';

/** Maps an HTTP failure to a StepError: 429 and 5xx are retryable, the rest are not. */
export async function httpError(vendor: string, res: Response): Promise<StepError> {
  const body = await res.text().catch(() => '');
  const retryable = res.status === 429 || res.status >= 500;
  return new StepError(
    `${vendor.toUpperCase()}_HTTP_${res.status}`,
    `${vendor} returned ${res.status}: ${body.slice(0, 300)}`,
    retryable,
  );
}
