import type { AiCredit } from '@/contracts/ai.contract';
import { apiClient } from '@/lib/api-client';
import { ensureSession } from '@/lib/auth/ensure-session';

import { creditsNow, recheckCredits, refreshCredits } from '../hooks/use-credits';
import { failureFrom, type AiFailure } from './ai-errors';
import { requestChoice } from './current-choice';
import { markDataNoticeSeen } from './data-notice';

/** The server gives up after a minute at the latest. */
const TIMEOUT_MS = 90_000;

export type AiAnswer<T> = { ok: true; data: T } | { ok: false; failure: AiFailure };

/** What says that an AI answered at all, and not the templates in its place. */
interface Answered {
  provider?: string;
  credit?: AiCredit;
}

/** One request to the chosen AI that is answered as a whole: a review or a draft. Never throws. */
export async function askAi<T extends Answered>(
  path: '/ai/assist' | '/ai/review',
  body: Record<string, unknown>,
): Promise<AiAnswer<T>> {
  await ensureSession();
  const choice = await requestChoice();
  const { provider } = choice;
  const seen = creditsNow().overview;
  try {
    const data = await apiClient<T>(path, { method: 'POST', timeoutMs: TIMEOUT_MS, body: { ...body, ...choice } });
    if (provider === 'ezcv') {
      void refreshCredits();
      markDataNoticeSeen();
    }
    // The templates are for whoever chose them; from another AI they are a failure in disguise.
    if (provider !== 'builtin' && data.provider === 'builtin') {
      return { ok: false, failure: { code: 'AI_FAILED', resumesAt: null, credit: data.credit, seen } };
    }
    return { ok: true, data };
  } catch (error) {
    const failure = failureFrom(error, provider, seen);
    if (failure.credit === 'checking') recheckCredits();
    else if (provider === 'ezcv') void refreshCredits();
    return { ok: false, failure };
  }
}
