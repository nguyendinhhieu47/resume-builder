import assert from 'node:assert/strict';
import test from 'node:test';

import type { Order } from '../../../../contracts/billing.contract.ts';
import { createOrderWatch } from '../order-watch.ts';
import { order } from './samples-shop.ts';

const START = Date.parse('2026-12-25T03:00:00Z');
const answered = (status: number, code: string) => Object.assign(new Error(code), { status, code });

/** A clock that only moves when told, with the requests held until they are answered. */
function setup() {
  const page = { now: START, isVisible: true, serverAhead: 0 };
  const asked: Array<{ resolve: (seen: Order) => void; reject: (error: unknown) => void }> = [];
  let timer: { at: number; run: () => void } | null = null;
  const watch = createOrderWatch({
    fetchOrder: () =>
      new Promise((resolve, reject) =>
        asked.push({
          resolve: (seen) => resolve({ order: seen, serverNow: new Date(page.now + page.serverAhead) }),
          reject,
        }),
      ),
    isVisible: () => page.isVisible,
    now: () => page.now,
    setTimer: (run, ms) => {
      assert.equal(timer, null, 'one timer at a time');
      timer = { at: page.now + ms, run };
      return () => {
        timer = null;
      };
    },
  });
  const settle = () => new Promise<void>((resolve) => setTimeout(resolve, 0));
  return {
    watch,
    page,
    asked,
    waits: () => timer && timer.at - page.now,
    /** Lets the time pass to the next request. */
    next() {
      assert.ok(timer, 'nothing is planned');
      const { at, run } = timer;
      timer = null;
      page.now = Math.max(page.now, at);
      run();
    },
    pass(ms: number) {
      page.now += ms;
    },
    async answer(seen: Order | Error) {
      const { resolve, reject } = asked[asked.length - 1];
      if (seen instanceof Error) reject(seen);
      else resolve(seen);
      await settle();
    },
  };
}

test('a waiting order is asked for every 4 seconds, and every 15 after 5 minutes', async () => {
  const { watch, asked, waits, next, answer, pass } = setup();
  watch.start();
  assert.equal(watch.getSnapshot().status, 'loading');
  await answer(order());
  assert.equal(watch.getSnapshot().status, 'ready');
  assert.equal(waits(), 4000);
  next();
  assert.equal(asked.length, 2);
  await answer(order());
  assert.equal(waits(), 4000);
  pass(5 * 60_000);
  next();
  await answer(order());
  assert.equal(waits(), 15_000);
});

test('it never asks while an answer is on its way', async () => {
  const { watch, asked, waits, answer } = setup();
  watch.start();
  void watch.check();
  watch.resume();
  watch.resume();
  assert.equal(asked.length, 1);
  assert.equal(waits(), null);
  await answer(order());
  assert.equal(asked.length, 1);
  assert.equal(waits(), 4000);
  // Asked by hand, the planned request is not made as well.
  void watch.check();
  assert.equal(waits(), null);
  assert.equal(asked.length, 2);
});

test('a hidden tab does not ask, and asks once when the person comes back', async () => {
  const { watch, page, asked, waits, answer } = setup();
  watch.start();
  await answer(order());
  page.isVisible = false;
  watch.pause();
  assert.equal(waits(), null);
  page.isVisible = true;
  watch.resume();
  assert.equal(asked.length, 2);
  // Hidden while the answer is on its way: it is shown, and nothing follows it.
  page.isVisible = false;
  watch.pause();
  await answer(order({ state: 'short', receivedVnd: 10000, missingVnd: 15000 }));
  assert.equal(watch.getSnapshot().order?.state, 'short');
  assert.equal(waits(), null);
});

for (const state of ['paid', 'short', 'expired'] as const) {
  test(`${state} ends the waiting; coming back to the page asks once more`, async () => {
    const { watch, asked, waits, answer } = setup();
    watch.start();
    await answer(order({ state }));
    assert.equal(waits(), null);
    watch.resume();
    assert.equal(asked.length, 2);
    await answer(order({ state: 'paid', creditsGranted: 30 }));
    assert.equal(watch.getSnapshot().order?.state, 'paid');
    assert.equal(waits(), null);
  });
}

test('the end of the 30 minutes is noticed when it comes, not up to 15 seconds later', async () => {
  const { watch, waits, answer, pass, next } = setup();
  watch.start();
  await answer(order());
  pass(30 * 60_000 - 10_000);
  next();
  await answer(order());
  // 10 seconds are left; a second more, as the server's clock is known to the second.
  assert.equal(waits(), 11_000);
  next();
  await answer(order());
  assert.equal(waits(), 15_000);
});

test('a failed request keeps what is known, says so, and is followed by the next', async () => {
  const { watch, waits, next, answer } = setup();
  watch.start();
  await answer(order());
  for (const error of [new TypeError('Failed to fetch'), answered(503, 'AUTH_UNAVAILABLE'), answered(429, 'RATE_LIMITED')]) {
    next();
    await answer(error);
    const seen = watch.getSnapshot();
    assert.deepEqual([seen.status, seen.order?.code, seen.isBehind], ['ready', 'EZCV7K2M9PQR', true]);
    assert.equal(waits(), 4000);
  }
  next();
  await answer(order());
  assert.equal(watch.getSnapshot().isBehind, false);
});

test('the first request fails: nothing is claimed, and it goes on trying', async () => {
  const { watch, waits, next, answer } = setup();
  watch.start();
  await answer(new TypeError('Failed to fetch'));
  assert.deepEqual([watch.getSnapshot().status, watch.getSnapshot().order], ['unavailable', null]);
  assert.equal(waits(), 4000);
  next();
  await answer(order());
  assert.equal(watch.getSnapshot().status, 'ready');
});

test('a failed check of a finished order is not repeated by itself', async () => {
  const { watch, waits, answer } = setup();
  watch.start();
  await answer(order({ state: 'expired' }));
  void watch.check();
  await answer(new TypeError('Failed to fetch'));
  assert.equal(watch.getSnapshot().isBehind, true);
  assert.equal(waits(), null);
});

test('an order of somebody else, or none, shows nothing and ends the questions', async () => {
  const { watch, asked, waits, next, answer } = setup();
  watch.start();
  await answer(order());
  next();
  await answer(answered(404, 'ORDER_NOT_FOUND'));
  assert.deepEqual([watch.getSnapshot().status, watch.getSnapshot().order], ['not-found', null]);
  assert.equal(waits(), null);
  watch.resume();
  assert.equal(asked.length, 2);
});

test('the end of the session ends the questions', async () => {
  for (const code of ['UNAUTHORIZED', 'SESSION_CHANGED']) {
    const { watch, asked, waits, next, answer } = setup();
    watch.start();
    await answer(order());
    next();
    await answer(answered(401, code));
    assert.deepEqual([watch.getSnapshot().status, watch.getSnapshot().order], ['signed-out', null]);
    assert.equal(waits(), null);
    watch.resume();
    assert.equal(asked.length, 2);
  }
});

test('after leaving the page nothing is asked, and a late answer changes nothing', async () => {
  const { watch, asked, waits, answer } = setup();
  const stop = watch.start();
  await answer(order());
  void watch.check();
  stop();
  await answer(order({ state: 'paid' }));
  assert.equal(watch.getSnapshot().order?.state, 'waiting');
  assert.equal(waits(), null);
  // React starts effects twice in development.
  watch.start();
  assert.equal(asked.length, 3);
  await answer(order({ state: 'paid' }));
  assert.equal(watch.getSnapshot().order?.state, 'paid');
});

test('the time left follows the clock of the server, not that of the device', async () => {
  const { watch, page, answer } = setup();
  page.serverAhead = 10 * 60_000;
  watch.start();
  await answer(order());
  assert.equal(watch.getSnapshot().clockOffsetMs, 10 * 60_000);
});

test('what is shown is judged by the time of the last answer, and of a question that is on its way or failed', async () => {
  const { watch, page, answer, pass } = setup();
  page.serverAhead = 60_000;
  watch.start();
  await answer(order({ state: 'expired' }));
  assert.equal(watch.getSnapshot().asOf, START + 60_000);
  // A phone tab, opened again after two days without a network.
  const days = 48 * 3_600_000;
  pass(days);
  watch.resume();
  assert.equal(watch.getSnapshot().asOf, START + 60_000 + days);
  pass(5000);
  await answer(new TypeError('Failed to fetch'));
  assert.equal(watch.getSnapshot().asOf, START + 60_000 + days + 5000);
});
