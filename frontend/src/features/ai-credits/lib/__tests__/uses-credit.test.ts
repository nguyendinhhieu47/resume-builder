import assert from 'node:assert/strict';
import test from 'node:test';

import { restingFree, usesCredit } from '../ezcv-access.ts';
import { NEXT_DAY, guest, overview, refused, registered } from './samples.ts';

test('the cost is named only for EzCV AI, and only where credits are counted', () => {
  const mine = registered(overview());
  assert.equal(usesCredit('ezcv', mine), true);
  for (const other of ['builtin', 'openai', 'gemini', 'ollama'] as const) assert.equal(usesCredit(other, mine), false);
  assert.equal(usesCredit('ezcv', registered(overview({ unlimited: true }))), false);
  assert.equal(usesCredit('ezcv', guest(overview({ unlimited: true }))), false);
  assert.equal(usesCredit('ezcv', registered(refused('AI_NOT_CONFIGURED', { configured: false }))), false);
  // The balance is not read yet, or could not be: a press may cost one.
  assert.equal(usesCredit('ezcv', registered(null)), true);
});

test('free credits that rest until next month are told, whatever else is wrong', () => {
  // The paid ones work, so the server names no date.
  assert.equal(restingFree(overview({ free: 3, paid: 80, next: 'paid', trialExhausted: true, resumesAt: null })), 3);
  // Paused for today: the date is that of the pause, not of the free credits.
  const paused = refused('AI_PAUSED_TODAY', { free: 3, paid: 80, trialExhausted: true, resumesAt: NEXT_DAY });
  assert.equal(restingFree(paused), 3);
  assert.equal(restingFree(refused('CREDITS_EXHAUSTED', { free: 2, trialExhausted: true, resumesAt: NEXT_DAY })), 2);
});

test('no free credits rest when they work, when there are none, and where nothing is counted', () => {
  assert.equal(restingFree(overview({ free: 3 })), 0);
  assert.equal(restingFree(refused('AI_PAUSED_TODAY', { free: 3, resumesAt: NEXT_DAY })), 0);
  assert.equal(restingFree(overview({ free: 0, paid: 5, trialExhausted: true })), 0);
  assert.equal(restingFree(overview({ trialExhausted: true, unlimited: true })), 0);
  assert.equal(restingFree(refused('AI_NOT_CONFIGURED', { configured: false, trialExhausted: true })), 0);
  assert.equal(restingFree(null), 0);
});
