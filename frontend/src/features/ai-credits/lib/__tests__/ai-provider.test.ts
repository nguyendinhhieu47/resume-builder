import assert from 'node:assert/strict';
import test from 'node:test';

import { resolveProvider } from '../ai-provider.ts';
import { countsCredits, creditsLeft, ezcvAccess } from '../ezcv-access.ts';
import { guest, NEXT_DAY, overview, refused, registered } from './samples.ts';

test('a saved choice always wins', () => {
  for (const saved of ['builtin', 'openai', 'gemini', 'ollama'] as const) {
    assert.equal(resolveProvider(saved, registered(overview())), saved);
    assert.equal(resolveProvider(saved, registered(null)), saved);
    assert.equal(resolveProvider(saved, guest(null)), saved);
  }
  assert.equal(resolveProvider('ezcv', registered(refused('CREDITS_EXHAUSTED'))), 'ezcv');
});

test('without a choice registered people get EzCV AI and guests the templates', () => {
  assert.equal(resolveProvider(undefined, registered(overview())), 'ezcv');
  assert.equal(resolveProvider(undefined, registered(refused('EMAIL_NOT_VERIFIED'))), 'ezcv');
  assert.equal(resolveProvider(undefined, registered(refused('CREDITS_EXHAUSTED'))), 'ezcv');
  assert.equal(resolveProvider(undefined, guest(refused('REGISTRATION_REQUIRED'))), 'builtin');
  assert.equal(resolveProvider(undefined, guest(null)), 'builtin');
  // What an old or foreign version stored.
  assert.equal(resolveProvider('something', registered(overview())), 'ezcv');
});

test('a balance that cannot be loaded leaves EzCV AI usable', () => {
  assert.equal(resolveProvider(undefined, registered(null)), 'ezcv');
  assert.equal(ezcvAccess(registered(null)), 'unknown');
});

test('EzCV AI is not offered where the server has none, whatever else stands in the way', () => {
  for (const reason of ['AI_NOT_CONFIGURED', 'REGISTRATION_REQUIRED', 'EMAIL_NOT_VERIFIED']) {
    const none = refused(reason, { configured: false });
    assert.equal(ezcvAccess(guest(none)), 'off');
    assert.equal(ezcvAccess(registered(none)), 'off');
    assert.equal(resolveProvider(undefined, registered(none)), 'builtin');
    assert.equal(resolveProvider('ezcv', registered(none)), 'builtin');
  }
  // A guest is invited only once it is known that there is something to be invited to.
  assert.equal(ezcvAccess(guest(null)), 'off');
});

test('what stands between a person and EzCV AI', () => {
  assert.equal(ezcvAccess(registered(overview())), 'ready');
  assert.equal(ezcvAccess(guest(refused('REGISTRATION_REQUIRED'))), 'guest');
  assert.equal(ezcvAccess(registered(refused('EMAIL_NOT_VERIFIED'))), 'unconfirmed');
  assert.equal(ezcvAccess(registered(refused('CREDITS_EXHAUSTED'))), 'empty');
  assert.equal(ezcvAccess(registered(refused('AI_PAUSED_TODAY', { resumesAt: NEXT_DAY }))), 'paused');
  assert.equal(ezcvAccess(registered(refused('AI_BUDGET_REACHED', { resumesAt: NEXT_DAY }))), 'paused');
  assert.equal(ezcvAccess(registered(refused('SOMETHING_NEW'))), 'unknown');
});

test('a copy without credits is open to guests, who still start with the templates', () => {
  const open = guest(overview({ unlimited: true, next: null, free: 0 }));
  assert.equal(ezcvAccess(open), 'ready');
  assert.equal(resolveProvider(undefined, open), 'builtin');
  assert.equal(resolveProvider('ezcv', open), 'ezcv');
  assert.equal(resolveProvider('ezcv', guest(refused('REGISTRATION_REQUIRED'))), 'builtin');
});

test('credits are mentioned only where they count', () => {
  assert.equal(countsCredits(registered(overview())), true);
  assert.equal(countsCredits(registered(null)), true);
  assert.equal(countsCredits(registered(overview({ unlimited: true }))), false);
  assert.equal(countsCredits(registered(refused('AI_NOT_CONFIGURED', { configured: false }))), false);
});

test('the number left is what can be used now, and there is none without credits or a balance', () => {
  assert.equal(creditsLeft(overview({ free: 2, paid: 27 })), 29);
  assert.equal(creditsLeft(overview({ free: 2, paid: 5, trialExhausted: true, next: 'paid' })), 5);
  assert.equal(creditsLeft(refused('CREDITS_EXHAUSTED', { free: 0 })), 0);
  assert.equal(creditsLeft(overview({ unlimited: true })), null);
  assert.equal(creditsLeft(refused('EMAIL_NOT_VERIFIED', { free: 0 })), null);
  assert.equal(creditsLeft(refused('REGISTRATION_REQUIRED', { free: 0 })), null);
  assert.equal(creditsLeft(null), null);
});
