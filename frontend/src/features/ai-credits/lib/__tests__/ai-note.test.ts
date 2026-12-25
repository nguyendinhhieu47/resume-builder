import assert from 'node:assert/strict';
import test from 'node:test';

import type { AiFailure } from '../ai-errors.ts';
import { aiNote, balanceNotes } from '../ai-note.ts';
import { guest, NEXT_DAY, overview, refused, registered } from './samples.ts';

const failure = (code: string, patch: Partial<AiFailure> = {}): AiFailure =>
  ({ code, provider: 'ezcv', resumesAt: null, credit: 'none', seen: null, ...patch });
const ezcv = { provider: 'ezcv', hasKey: false, failure: null } as const;

test('nothing is said while nothing stands in the way', () => {
  assert.equal(aiNote({ ...ezcv, credits: registered(overview()) }), null);
  assert.equal(aiNote({ ...ezcv, credits: registered(null) }), null);
  assert.equal(aiNote({ ...ezcv, provider: 'builtin', credits: guest(refused('REGISTRATION_REQUIRED')) }), null);
});

test('at zero there is a way to buy, without credits left out of the reason', () => {
  const none = aiNote({ ...ezcv, credits: registered(refused('CREDITS_EXHAUSTED', { free: 0 })) });
  assert.deepEqual([none?.key, none?.action], ['creditsExhausted', 'buy']);
  const resting = aiNote({ ...ezcv, credits: registered(refused('CREDITS_EXHAUSTED', { resumesAt: NEXT_DAY, trialExhausted: true })) });
  assert.deepEqual([resting?.key, resting?.time, resting?.action], ['freePaused', NEXT_DAY, 'buy']);
});

test('an unconfirmed address leads to its confirmation', () => {
  const note = aiNote({ ...ezcv, credits: registered(refused('EMAIL_NOT_VERIFIED')) });
  assert.deepEqual([note?.key, note?.action], ['emailNotVerified', 'confirm']);
});

test('a pause says when it ends and that the credits stay; without credits it does not mention them', () => {
  const paused = aiNote({ ...ezcv, credits: registered(refused('AI_BUDGET_REACHED', { resumesAt: NEXT_DAY })) });
  assert.deepEqual([paused?.key, paused?.time, paused?.credit, paused?.action], ['budgetReached', NEXT_DAY, 'kept', undefined]);
  const open = aiNote({ ...ezcv, credits: registered(refused('AI_BUDGET_REACHED', { resumesAt: NEXT_DAY, unlimited: true })) });
  assert.equal(open?.credit, undefined);
});

test('an own-key AI without its key says so and offers EzCV AI to those who can use it', () => {
  const base = { provider: 'openai', hasKey: false, failure: null } as const;
  const note = aiNote({ ...base, credits: registered(overview()) });
  assert.deepEqual([note?.key, note?.action], ['keyRequired', 'useEzcv']);
  assert.equal(aiNote({ ...base, credits: guest(refused('REGISTRATION_REQUIRED')) })?.action, undefined);
  assert.equal(aiNote({ ...base, credits: registered(refused('AI_NOT_CONFIGURED', { configured: false })) })?.action, undefined);
  assert.equal(aiNote({ ...base, hasKey: true, credits: registered(overview()) }), null);
  assert.equal(aiNote({ ...base, provider: 'ollama', credits: registered(overview()) }), null);
  // The key has been typed since the server asked for it.
  assert.equal(aiNote({ ...base, hasKey: true, failure: failure('API_KEY_REQUIRED'), credits: registered(overview()) }), null);
});

test('a refusal shows at once and gives way to the balance read after it', () => {
  const seen = overview({ free: 1 });
  const refusal = failure('CREDITS_EXHAUSTED', { seen });
  assert.equal(aiNote({ ...ezcv, failure: refusal, credits: registered(seen) })?.key, 'creditsExhausted');
  assert.equal(aiNote({ ...ezcv, failure: refusal, credits: registered(null) })?.key, 'creditsExhausted');
  assert.equal(aiNote({ ...ezcv, failure: refusal, credits: registered(refused('AI_PAUSED_TODAY', { resumesAt: NEXT_DAY })) })?.key, 'pausedToday');
  // The free credits came with that reading, or somebody bought some in another tab.
  assert.deepEqual(aiNote({ ...ezcv, failure: refusal, credits: registered(overview()) })?.key, 'canSendNow');
});

test('a refusal that is not about the account stays, and says that no credit was taken', () => {
  const note = aiNote({ ...ezcv, failure: failure('AI_BUSY'), credits: registered(overview()) });
  assert.deepEqual([note?.key, note?.credit], ['busy', 'none']);
  const failed = aiNote({ ...ezcv, failure: failure('AI_FAILED', { credit: 'returned' }), credits: registered(overview()) });
  assert.deepEqual([failed?.key, failed?.credit], ['failed', 'returned']);
});

test('EzCV AI that is gone from the server is said to be, without a word about credits', () => {
  const gone = failure('AI_NOT_CONFIGURED');
  const none = registered(refused('AI_NOT_CONFIGURED', { configured: false }));
  for (const [provider, credits] of [['ezcv', registered(null)], ['builtin', none]] as const) {
    const note = aiNote({ provider, hasKey: false, failure: gone, credits });
    assert.deepEqual([note?.key, note?.credit, note?.action], ['notConfigured', undefined, undefined]);
  }
});

test('after a lost connection a newer balance alone does not say what became of the credit', () => {
  const seen = overview();
  const lost = failure('OFFLINE', { credit: 'checking', seen });
  // The server may still hold the credit when the balance is read again.
  for (const now of [seen, null, overview({ free: 2 })]) {
    assert.equal(aiNote({ ...ezcv, failure: lost, credits: registered(now) })?.credit, 'checking');
  }
  assert.equal(aiNote({ ...ezcv, failure: lost, credits: registered(overview({ unlimited: true })) })?.credit, undefined);
});

test('the failure of an own-key AI speaks of its settings', () => {
  const own = failure('AI_FAILED', { provider: 'openai', credit: undefined });
  for (const provider of ['openai', 'ezcv'] as const) {
    const note = aiNote({ provider, hasKey: true, failure: own, credits: registered(overview()) });
    assert.deepEqual([note?.key, note?.credit], ['ownAiFailed', undefined]);
  }
});

test('a failure of EzCV AI never points at a key of the person, also when another tab chose another AI', () => {
  const note = aiNote({ provider: 'openai', hasKey: true, failure: failure('AI_FAILED', { credit: 'returned' }), credits: registered(overview()) });
  assert.deepEqual([note?.key, note?.credit], ['failed', 'returned']);
});

test('free credits that come another day, or came before, are not "used up"', () => {
  const zero = { free: 0, paid: 0 };
  const cases = [
    [{ ...zero, trialPending: true }, 'freeTomorrow'],
    [{ ...zero, trialUsedBefore: true }, 'freeUsedBefore'],
    [zero, 'creditsExhausted'],
  ] as const;
  for (const [patch, key] of cases) {
    const credits = registered(refused('CREDITS_EXHAUSTED', patch));
    for (const refusal of [null, failure('CREDITS_EXHAUSTED', { seen: credits.overview })]) {
      const note = aiNote({ ...ezcv, failure: refusal, credits });
      assert.deepEqual([note?.key, note?.action], [key, 'buy']);
    }
  }
});

test('beside the balance the rest of the free credits is said once', () => {
  const notes = (patch: Parameters<typeof overview>[0]) => {
    const { note, resting } = balanceNotes(registered(overview(patch)));
    return [note?.key, resting];
  };
  const none = { available: false, reason: 'CREDITS_EXHAUSTED', next: null, trialExhausted: true } as const;
  assert.deepEqual(notes({ ...none, free: 3, paid: 0, resumesAt: NEXT_DAY }), ['freePaused', 0]);
  // Without a time only the line about them says why they do not count.
  assert.deepEqual(notes({ ...none, free: 3, paid: 0, resumesAt: null }), [undefined, 3]);
  assert.deepEqual(notes({ free: 3, paid: 80, next: 'paid', trialExhausted: true }), [undefined, 3]);
  const pausedToday = { ...none, reason: 'AI_PAUSED_TODAY', free: 3, paid: 80, resumesAt: NEXT_DAY };
  assert.deepEqual(notes(pausedToday), ['pausedToday', 3]);
  assert.deepEqual(notes({ ...none, trialExhausted: false, free: 0, paid: 0 }), [undefined, 0]);
});
