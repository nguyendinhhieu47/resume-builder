import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

import { SUPPORTED_LOCALES } from '../../../../i18n/locales.ts';
import { ApiError } from '../../../../lib/api-client.ts';
import { aiErrorKey, aiErrorMessage, failureFrom } from '../ai-errors.ts';
import { NEXT_DAY } from './samples.ts';

/** Every code of Tasks 1 and 2, and those that come before the AI is reached. */
const CODES = [
  'REGISTRATION_REQUIRED', 'EMAIL_NOT_VERIFIED', 'AI_NOT_CONFIGURED', 'AI_PAUSED_TODAY', 'AI_BUDGET_REACHED',
  'CREDITS_EXHAUSTED', 'AI_BUSY', 'API_KEY_REQUIRED', 'AI_INPUT_TOO_LARGE', 'AI_FAILED', 'RATE_LIMITED',
  'UNAUTHORIZED', 'SESSION_ENDED', 'SESSION_CHANGED', 'SESSION_INVALID', 'UNSAFE_BASE_URL', 'PAYLOAD_TOO_LARGE', 'OFFLINE', 'TIMEOUT',
  'UNEXPECTED_ANSWER',
];

function errorsOf(locale: string): Record<string, string> {
  const file = new URL(`../../../../i18n/messages/${locale}/credits.json`, import.meta.url);
  return JSON.parse(fs.readFileSync(file, 'utf8')).errors;
}

test('every code has its own words in all six locales', () => {
  for (const locale of SUPPORTED_LOCALES) {
    const errors = errorsOf(locale);
    for (const code of CODES) {
      assert.notEqual(aiErrorKey(code), aiErrorKey('SOMETHING_NEW'), code);
      assert.ok(errors[aiErrorKey(code)], `${locale}: ${code}`);
    }
    assert.ok(errors[aiErrorKey('SOMETHING_NEW')], locale);
    assert.match(errors[aiErrorKey('AI_PAUSED_TODAY')], /\{time\}/);
    assert.match(errors[aiErrorKey('AI_BUDGET_REACHED')], /\{time\}/);
  }
});

test('a pause names when it ends, and says so differently when that is not known', () => {
  const pause = { code: 'AI_PAUSED_TODAY', resumesAt: NEXT_DAY };
  assert.deepEqual(aiErrorMessage(pause), { key: 'pausedToday', time: NEXT_DAY });
  assert.deepEqual(aiErrorMessage({ ...pause, resumesAt: null }), { key: 'pausedForNow', time: null });
  assert.deepEqual(aiErrorMessage({ code: 'AI_BUDGET_REACHED', resumesAt: null }), { key: 'pausedForNow', time: null });
  // Only free credits are left, and they rest until next month.
  assert.deepEqual(aiErrorMessage({ code: 'CREDITS_EXHAUSTED', resumesAt: NEXT_DAY }), { key: 'freePaused', time: NEXT_DAY });
  assert.deepEqual(aiErrorMessage({ code: 'CREDITS_EXHAUSTED', resumesAt: null }), { key: 'creditsExhausted', time: null });
  for (const locale of SUPPORTED_LOCALES) {
    const errors = errorsOf(locale);
    for (const key of ['pausedForNow', 'freePaused', 'creditsExhausted', 'freeTomorrow', 'freeUsedBefore']) assert.ok(errors[key], `${locale}: ${key}`);
  }
});

test('Vietnamese says bạn and lượt, never the technical words', () => {
  const file = new URL('../../../../i18n/messages/vi/credits.json', import.meta.url);
  assert.doesNotMatch(fs.readFileSync(file, 'utf8').replace(/"[A-Za-z]+":/g, ''), /credit|token|provider/i);
});

const answer = (status: number, body: Record<string, unknown>) =>
  new ApiError(status, String(body.code ?? 'UNKNOWN_ERROR'), 'English, never shown', undefined, undefined, body);

test('whether the credit came back is what the server said', () => {
  const failed = failureFrom(answer(502, { code: 'AI_FAILED', credit: 'returned' }), 'ezcv', null);
  assert.deepEqual([failed.code, failed.credit, failed.provider], ['AI_FAILED', 'returned', 'ezcv']);
  assert.equal(failureFrom(answer(502, { code: 'AI_FAILED', credit: 'spent' }), 'ezcv', null).credit, 'spent');
});

test('a refusal takes no credit, and an answer that never came leaves it open', () => {
  for (const code of ['AI_BUSY', 'AI_INPUT_TOO_LARGE', 'CREDITS_EXHAUSTED', 'RATE_LIMITED', 'UNAUTHORIZED']) {
    assert.equal(failureFrom(answer(503, { code }), 'ezcv', null).credit, 'none', code);
  }
  for (const unknown of [answer(500, { code: 'INTERNAL_ERROR' }), answer(504, {}), new TypeError('Failed to fetch'), new DOMException('x', 'AbortError')]) {
    assert.equal(failureFrom(unknown, 'ezcv', null).credit, 'checking');
  }
  assert.equal(failureFrom(new TypeError('Failed to fetch'), 'ezcv', null).code, 'OFFLINE');
  assert.equal(failureFrom(new DOMException('x', 'AbortError'), 'ezcv', null).code, 'TIMEOUT');
  // The answer came, but cut off or in another shape: it may well have been paid for.
  const unread = failureFrom(new SyntaxError('Unexpected end of JSON input'), 'ezcv', null);
  assert.deepEqual([aiErrorKey(unread.code), unread.credit], ['unreadable', 'checking']);
});

test('nothing is said about credits for another AI', () => {
  assert.equal(failureFrom(answer(422, { code: 'API_KEY_REQUIRED' }), 'openai', null).credit, undefined);
  assert.equal(failureFrom(new TypeError('Failed to fetch'), 'gemini', null).credit, undefined);
});

test('resumesAt is kept only when it is a date', () => {
  assert.equal(failureFrom(answer(429, { code: 'AI_PAUSED_TODAY', resumesAt: NEXT_DAY }), 'ezcv', null).resumesAt, NEXT_DAY);
  assert.equal(failureFrom(answer(429, { code: 'AI_PAUSED_TODAY', resumesAt: 'soon' }), 'ezcv', null).resumesAt, null);
});
