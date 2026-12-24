import assert from 'node:assert/strict';
import test from 'node:test';

import {
  codeSent,
  createResetProgressStore,
  EMPTY_PROGRESS,
  parseProgress,
  startWithEmail,
} from '../reset-progress.ts';

const NOW = 1_800_000_000_000;
const MINUTE = 60_000;

test('nothing or nonsense stored starts at the first step', () => {
  for (const raw of [null, '', '{', '[]', '7', 'null', '{"email":5,"sentAt":"x"}']) {
    assert.deepEqual(parseProgress(raw, NOW), EMPTY_PROGRESS, String(raw));
  }
});

test('the second step survives a reload while the code can still work', () => {
  const sent = codeSent('an@example.com', NOW);
  const raw = JSON.stringify(sent);
  assert.deepEqual(parseProgress(raw, NOW + 29 * MINUTE), sent);
  // The code is dead by now: ask for a new one, with the address kept.
  assert.deepEqual(parseProgress(raw, NOW + 31 * MINUTE), { email: 'an@example.com', sentAt: null });
});

test('coming from the sign-in form', () => {
  const sent = codeSent('an@example.com', NOW);
  assert.deepEqual(startWithEmail(EMPTY_PROGRESS, 'an@example.com'), { email: 'an@example.com', sentAt: null });
  // Back for the same address, or with nothing typed: the code on its way is still good.
  assert.deepEqual(startWithEmail(sent, ' AN@example.com '), sent);
  assert.deepEqual(startWithEmail(sent, ''), sent);
  assert.deepEqual(startWithEmail(sent, 'binh@example.com'), { email: 'binh@example.com', sentAt: null });
});

const KEY = 'ezcv_password_reset';

function setUp(initial: string | null = null) {
  const items = new Map<string, string>(initial === null ? [] : [[KEY, initial]]);
  const clock = { now: NOW };
  const open = () =>
    createResetProgressStore({
      now: () => clock.now,
      storage: () => ({
        getItem: (key) => items.get(key) ?? null,
        setItem: (key, value) => void items.set(key, value),
        removeItem: (key) => void items.delete(key),
      }),
    });
  return { items, clock, open, store: open() };
}

test('the store tells its readers of each step and answers the same object in between', () => {
  const { items, store, open } = setUp();
  let calls = 0;
  const stop = store.subscribe(() => calls++);
  assert.equal(store.read(), store.read());
  store.write(codeSent('an@example.com', NOW));
  assert.deepEqual([calls, store.read()], [1, codeSent('an@example.com', NOW)]);
  assert.deepEqual(open().read(), codeSent('an@example.com', NOW));

  store.write(EMPTY_PROGRESS);
  assert.deepEqual([calls, items.size], [2, 0]);
  stop();
  store.write(codeSent('an@example.com', NOW));
  assert.equal(calls, 2);
});

test('after the reset nothing is stored, while the page keeps its last step', () => {
  const { items, store } = setUp(JSON.stringify(codeSent('an@example.com', NOW)));
  let calls = 0;
  const stop = store.subscribe(() => calls++);
  assert.equal(store.read().email, 'an@example.com');
  store.forget();
  assert.deepEqual([items.size, calls, store.read().email], [0, 0, 'an@example.com']);
  // Leaving the page and coming back starts over.
  stop();
  store.subscribe(() => {});
  assert.deepEqual(store.read(), EMPTY_PROGRESS);
});

test('a page opened later judges anew whether the code can still work', () => {
  const { clock, store } = setUp(JSON.stringify(codeSent('an@example.com', NOW)));
  store.subscribe(() => {})();
  assert.equal(store.read().sentAt, NOW);
  clock.now += 31 * MINUTE;
  store.subscribe(() => {});
  assert.deepEqual(store.read(), { email: 'an@example.com', sentAt: null });
});

test('the address from the sign-in form is carried along', () => {
  const { clock, store } = setUp();
  store.carry(' an@example.com ');
  assert.deepEqual(store.read(), { email: 'an@example.com', sentAt: null });
  store.write(codeSent('an@example.com', NOW));
  store.carry('an@example.com');
  assert.equal(store.read().sentAt, NOW);
  clock.now += 31 * MINUTE;
  store.carry('an@example.com');
  assert.equal(store.read().sentAt, null);
});

test('without storage the steps still work', () => {
  const store = createResetProgressStore({
    now: () => NOW,
    storage: () => {
      throw new Error('SecurityError');
    },
  });
  const stop = store.subscribe(() => {});
  store.write(codeSent('an@example.com', NOW));
  assert.equal(store.read().sentAt, NOW);
  store.forget();
  assert.equal(store.read().sentAt, NOW);
  stop();
});
