/**
 * @file ai-note.ts
 * @description The one thing to say beside a send button: why the last request was refused, or
 * what stands in the way of the next one.
 */

import type { AiProvider } from '../../../contracts/ai.contract.ts';
import { aiErrorMessage, type AiErrorMessage, type AiFailure, type CreditOutcome } from './ai-errors.ts';
import { countsCredits, ezcvAccess, missingTrial, restingFree, type CreditsView } from './ezcv-access.ts';

export type AiNoteAction = 'buy' | 'register' | 'confirm' | 'useEzcv';

/** `kept`: the credits stay during a pause. */
export type NoteCredit = CreditOutcome | 'kept';

export interface AiNote extends AiErrorMessage {
  credit?: NoteCredit;
  action?: AiNoteAction;
}

interface NoteFacts {
  provider: AiProvider;
  /** Whether the chosen AI has its key; it is forgotten with every reload. */
  hasKey: boolean;
  credits: CreditsView;
  /** Why the last request came to nothing. */
  failure: AiFailure | null;
}

const ACTION_OF_CODE: Record<string, AiNoteAction> = {
  CREDITS_EXHAUSTED: 'buy',
  REGISTRATION_REQUIRED: 'register',
  EMAIL_NOT_VERIFIED: 'confirm',
};

const PAUSES = ['AI_PAUSED_TODAY', 'AI_BUDGET_REACHED'];

/** Reasons that the balance names too, so a newer one overrules them. */
const NAMED_BY_BALANCE = [...Object.keys(ACTION_OF_CODE), ...PAUSES];

const needsKey = (provider: AiProvider) => provider === 'openai' || provider === 'gemini';

function noteOfReason(code: string, resumesAt: string | null, credits: CreditsView): AiNote {
  const note: AiNote = { ...aiErrorMessage({ code, resumesAt }), action: ACTION_OF_CODE[code] };
  if (note.key === 'creditsExhausted') note.key = missingTrial(credits.overview) ?? note.key;
  if (PAUSES.includes(code) && countsCredits(credits)) note.credit = 'kept';
  return note;
}

function standingNote({ provider, hasKey, credits }: NoteFacts): AiNote | null {
  const access = ezcvAccess(credits);
  if (needsKey(provider) && !hasKey) {
    const canOffer = access !== 'off' && access !== 'guest';
    return { key: 'keyRequired', time: null, action: canOffer ? 'useEzcv' : undefined };
  }
  const { overview } = credits;
  if (provider !== 'ezcv' || !overview?.reason || access === 'ready' || access === 'unknown') return null;
  return noteOfReason(overview.reason, overview.resumesAt, credits);
}

export function aiNote(facts: NoteFacts): AiNote | null {
  const { hasKey, credits, failure } = facts;
  if (!failure || (failure.code === 'API_KEY_REQUIRED' && hasKey)) return standingNote(facts);

  const isNewer = credits.overview !== null && credits.overview !== failure.seen;
  if (NAMED_BY_BALANCE.includes(failure.code)) {
    if (!isNewer) return noteOfReason(failure.code, failure.resumesAt, credits);
    return standingNote(facts) ?? { key: 'canSendNow', time: null };
  }
  if (failure.code === 'API_KEY_REQUIRED') return standingNote(facts);
  if (failure.code === 'AI_FAILED' && failure.provider !== 'ezcv' && failure.provider !== 'builtin') {
    return { key: 'ownAiFailed', time: null, credit: undefined };
  }
  const hasCredits = countsCredits(credits) && failure.code !== 'AI_NOT_CONFIGURED';
  return { ...aiErrorMessage(failure), credit: hasCredits ? failure.credit : undefined };
}

/** What to say beside the number of credits, which itself says when there are none, and how many free ones rest. */
export function balanceNotes(credits: CreditsView): { note: AiNote | null; resting: number } {
  const reason = aiNote({ provider: 'ezcv', hasKey: false, credits, failure: null });
  return {
    note: reason?.key === 'creditsExhausted' ? null : reason,
    // `freePaused` says the same, and when they are back.
    resting: reason?.key === 'freePaused' ? 0 : restingFree(credits.overview),
  };
}
