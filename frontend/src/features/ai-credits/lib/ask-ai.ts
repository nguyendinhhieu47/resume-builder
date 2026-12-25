import type { AiCredit } from '@/contracts/ai.contract';
import { apiClient } from '@/lib/api-client';
import { ensureSession } from '@/lib/auth/ensure-session';
import { checkAuthor, type WorkOwner } from '@/lib/workspace/work-owner';

import { creditsNow, recheckCredits, refreshCredits } from './credits';
import { failureFrom, type AiFailure, type CreditOutcome } from './ai-errors';
import { requestChoice } from './current-choice';
import { markDataNoticeSeen } from './data-notice';
import { findLostCredit } from './find-credit';

/** The server gives up after a minute at the latest. */
const TIMEOUT_MS = 90_000;

export type AiAnswer<T> =
  | { ok: true; data: T }
  /** `later` is there while the credit is `checking`: what became of it. */
  | { ok: false; failure: AiFailure; later?: Promise<CreditOutcome> };

/** What says that an AI answered at all, and not the templates in its place. */
interface Answered {
  provider?: string;
  credit?: AiCredit;
  /** The text of a draft. */
  result?: unknown;
}

/** The templates give themselves more than one name, such as `builtin-ats-xyz`. */
export const isTemplate = ({ provider }: { provider?: string }) => provider?.startsWith('builtin') ?? false;

/**
 * One request to the chosen AI that is answered as a whole: a review or a draft. Asks for the
 * `owner` of the document or not at all. Never throws.
 */
export async function askAi<T extends Answered>(
  path: '/ai/assist' | '/ai/review',
  body: Record<string, unknown>,
  owner: WorkOwner,
): Promise<AiAnswer<T>> {
  let choice;
  try {
    await ensureSession();
    checkAuthor(owner);
    choice = await requestChoice();
    // The balance takes time, in which somebody else can sign in.
    checkAuthor(owner);
  } catch (error) {
    // Nothing was sent, so there is no credit to speak of.
    return { ok: false, failure: failureFrom(error, 'builtin', null) };
  }
  const { provider } = choice;
  const seen = creditsNow().overview;
  const startedAt = Date.now();
  try {
    const data = await apiClient<T>(path, { method: 'POST', timeoutMs: TIMEOUT_MS, body: { ...body, ...choice } });
    if (provider === 'ezcv') {
      void refreshCredits();
      markDataNoticeSeen();
    }
    // The templates are for whoever chose them; from another AI they are a failure in disguise.
    if (provider !== 'builtin' && isTemplate(data)) {
      return { ok: false, failure: { code: 'AI_FAILED', resumesAt: null, credit: data.credit, seen } };
    }
    if (path === '/ai/assist' && !(typeof data.result === 'string' && data.result.trim())) {
      const credit = provider === 'ezcv' ? (data.credit ?? 'unknown') : undefined;
      return { ok: false, failure: { code: 'UNEXPECTED_ANSWER', resumesAt: null, credit, seen } };
    }
    return { ok: true, data };
  } catch (error) {
    const failure = failureFrom(error, provider, seen);
    if (failure.credit === 'checking') {
      recheckCredits();
      return { ok: false, failure, later: findLostCredit(path === '/ai/review' ? 'review' : 'assist', startedAt) };
    }
    if (provider === 'ezcv') void refreshCredits();
    return { ok: false, failure };
  }
}
