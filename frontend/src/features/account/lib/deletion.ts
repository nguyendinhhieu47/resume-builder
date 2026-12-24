import { SERVICE_UNAVAILABLE, unavailableResult, type AccountResult } from '../../../lib/auth/account-result.ts';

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

/**
 * Runs the deletion. When its answer is lost on the way, the account may be gone all the same, so
 * `askForAccount` finds out. Only "no such user" counts: an ended session or an outage proves nothing.
 */
export async function deleteForGood(
  act: () => Promise<AccountResult>,
  askForAccount: () => Promise<unknown>
): Promise<AccountResult> {
  const answer = await act().catch(() => unavailableResult);
  if (answer.ok || answer.code !== SERVICE_UNAVAILABLE) return answer;
  try {
    await askForAccount();
  } catch (error) {
    if ((error as { code?: unknown }).code === 'USER_NOT_FOUND') return { ok: true, data: null };
  }
  return unavailableResult;
}
