import {
  SERVICE_UNAVAILABLE,
  unavailableResult,
  type AccountRefusal,
  type AccountResult,
} from '../../../lib/auth/account-result.ts';
import type { CreditsOverview } from '../../../contracts/billing.contract.ts';
import type { ClientRefreshOutcome } from '../../../lib/auth/refresh-failure.ts';

/** What deleting the account takes with it; null where the list could not be loaded. */
export interface Losses {
  cvs: number | null;
  letters: number | null;
  applications: number | null;
}

type Documents = ReadonlyArray<{ docType: 'resume' | 'cover_letter' }>;

/** `documents` are the lists that together hold all of them: in use, and in the trash. */
export function countLosses(
  documents: ReadonlyArray<Documents | null>,
  applications: readonly unknown[] | null
): Losses {
  const all = documents.some((list) => list === null) ? null : documents.flatMap((list) => list ?? []);
  const count = (docType: 'resume' | 'cover_letter') =>
    all && all.filter((doc) => doc.docType === docType).length;
  return {
    cvs: count('resume'),
    letters: count('cover_letter'),
    applications: applications && applications.length,
  };
}

/** What the dialog says about the bought credits; `unknown`: that they are lost, without a number. */
export type PaidLoss = { kind: 'none' } | { kind: 'unknown' } | { kind: 'count'; count: number };

/** `overview` is null while the balance is being read and when it cannot be. */
export function paidLoss({
  isRegistered,
  overview,
}: {
  isRegistered: boolean;
  overview: CreditsOverview | null;
}): PaidLoss {
  // Only a reading made with the account knows its balance.
  if (!isRegistered || !overview) return { kind: 'unknown' };
  return overview.paid > 0 ? { kind: 'count', count: overview.paid } : { kind: 'none' };
}

/** What the server says about this browser's session. `ended` does not say whether the user exists. */
export type SessionCheck = 'valid' | 'ended' | 'user-gone' | 'unknown';

/** The backend names a missing user only while it remembers the session; after that it refuses it. */
const REFUSALS = new Map<string, SessionCheck | 'expired'>([
  ['USER_NOT_FOUND', 'user-gone'],
  ['SESSION_INVALID', 'ended'],
  ['UNAUTHORIZED', 'expired'],
]);

/**
 * Asks after the session with a call that changes nothing. Only a refusal counts as ended: a server
 * that cannot be reached, or cannot tell, proves nothing.
 */
export async function checkSession(
  askForAccount: () => Promise<unknown>,
  refresh: () => Promise<ClientRefreshOutcome>
): Promise<SessionCheck> {
  const ask = async (): Promise<SessionCheck | 'expired'> => {
    try {
      await askForAccount();
      return 'valid';
    } catch (error) {
      return REFUSALS.get(String((error as { code?: unknown }).code)) ?? 'unknown';
    }
  };
  const first = await ask();
  if (first !== 'expired') return first;
  const outcome = await refresh();
  if (outcome !== 'refreshed') return outcome === 'refused' ? 'ended' : 'unknown';
  const second = await ask();
  return second === 'expired' ? 'unknown' : second;
}

export type Deletion =
  | { outcome: 'deleted' }
  /** No answer, and no session any more: most likely deleted, but nobody said so. */
  | { outcome: 'ended' }
  /** No answer, and the session still works: it did not happen. */
  | { outcome: 'not-deleted' }
  /** No answer, and no way to find out. */
  | { outcome: 'unanswered'; refusal: AccountRefusal }
  | { outcome: 'refused'; refusal: AccountRefusal };

/** Our own code for no answer, and what an answer without a code of the backend reads as (a gateway's). */
const NO_ANSWER = [SERVICE_UNAVAILABLE, 'UNKNOWN_ERROR'];

/**
 * Runs the deletion. When its answer is lost on the way the account may be gone all the same, so the
 * session is checked. `isUnsure`: an earlier try was not answered, so a refused session is its answer.
 */
export async function deleteForGood(
  act: () => Promise<AccountResult>,
  check: () => Promise<SessionCheck>,
  isUnsure: boolean
): Promise<Deletion> {
  const answer = await act().catch(() => unavailableResult);
  if (answer.ok) return { outcome: 'deleted' };
  if (!NO_ANSWER.includes(answer.code)) {
    const refusal = isUnsure ? REFUSALS.get(answer.code) : undefined;
    if (refusal === 'user-gone') return { outcome: 'deleted' };
    if (refusal === 'ended') return { outcome: 'ended' };
    // A token refused although the refresh went well proves nothing: `check` finds out, by its rules.
    if (refusal !== 'expired') return { outcome: 'refused', refusal: answer };
  }
  switch (await check()) {
    case 'user-gone':
      return { outcome: 'deleted' };
    case 'ended':
      return { outcome: 'ended' };
    case 'valid':
      return { outcome: 'not-deleted' };
    case 'unknown':
      return { outcome: 'unanswered', refusal: unavailableResult };
  }
}

/** Whether the next try may find the account gone. Only an answer that proves it exists clears that. */
export function isUnsureAfter(deletion: Deletion, isUnsure: boolean): boolean {
  switch (deletion.outcome) {
    case 'unanswered':
      return true;
    case 'refused':
      // The password was compared with the account's; other refusals may come before that.
      return isUnsure && deletion.refusal.code !== 'CURRENT_PASSWORD_WRONG';
    default:
      return false;
  }
}
