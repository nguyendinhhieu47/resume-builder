import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveSaveOutcome, type SaveOutcome } from '../save-outcome.ts';
import { createSaveQueue } from '../save-queue.ts';

const base = { savedOnServer: false, hasSession: true, httpStatus: null, stored: true };
const SAVED = resolveSaveOutcome({ ...base, savedOnServer: true });
const LOCAL = resolveSaveOutcome(base);
const SESSION = resolveSaveOutcome({ ...base, httpStatus: 401 });
const CONFLICT = resolveSaveOutcome({ ...base, httpStatus: 409 });
const RESEND: SaveOutcome = { ...LOCAL, resend: true };

function setup() {
  let value = 'v1';
  let unsaved = true;
  let versionKnown = true;
  const sent: Array<{ value: string; keepalive: boolean; answer: (o: SaveOutcome) => void }> = [];
  const settled: string[] = [];
  const starts: boolean[] = [];
  const timers = new Map<number, { fn: () => void; ms: number }>();
  let timerId = 0;
  let open = 0;
  let maxOpen = 0;
  const queue = createSaveQueue<string>({
    read: () => value,
    hasUnsaved: () => unsaved,
    canOverlap: () => versionKnown,
    send: (snapshot, { keepalive }) =>
      new Promise((resolve) => {
        open += 1;
        maxOpen = Math.max(maxOpen, open);
        sent.push({
          value: snapshot,
          keepalive,
          answer: (o) => {
            open -= 1;
            resolve(o);
          },
        });
      }),
    onStart: (background) => starts.push(background),
    onSettled: (snapshot, outcome) => {
      settled.push(`${snapshot}:${outcome.status}`);
      if (outcome.status === 'saved' && snapshot === value) unsaved = false;
    },
    setTimer: (fn, ms) => {
      timerId += 1;
      timers.set(timerId, { fn, ms });
      return timerId;
    },
    clearTimer: (id) => void timers.delete(id),
  });
  return {
    queue,
    sent,
    settled,
    starts,
    timers,
    edit: (next: string) => {
      value = next;
      unsaved = true;
    },
    answer: async (i: number, o: SaveOutcome) => {
      sent[i].answer(o);
      await new Promise((r) => setImmediate(r));
    },
    forgetVersion: () => {
      versionKnown = false;
    },
    delays: () => [...timers.values()].map((t) => t.ms),
    fire: () => {
      const [id, timer] = [...timers.entries()][0];
      timers.delete(id);
      timer.fn();
    },
    maxOpen: () => maxOpen,
  };
}

test('one request at a time; the newest edit is sent when the older one finishes', async () => {
  const s = setup();
  s.queue.request();
  s.edit('v2');
  s.queue.request();
  s.edit('v3');
  s.queue.request();
  assert.equal(s.sent.length, 1);
  await s.answer(0, SAVED);
  assert.deepEqual(s.sent.map((c) => c.value), ['v1', 'v3']);
  await s.answer(1, SAVED);
  assert.equal(s.sent.length, 2);
  assert.equal(s.maxOpen(), 1);
});

test('a local fallback retries after 15 s, doubling to 2 min, and stops once saved', async () => {
  const s = setup();
  s.queue.request();
  for (const [i, ms] of [15e3, 30e3, 60e3, 120e3, 120e3].entries()) {
    await s.answer(i, LOCAL);
    assert.deepEqual(s.delays(), [ms]);
    s.fire();
  }
  await s.answer(5, SAVED);
  assert.deepEqual(s.delays(), []);
  assert.deepEqual(s.starts, [false, true, true, true, true, true]);
});

test('coming back online retries at once, but not over a running request', async () => {
  const s = setup();
  s.queue.request();
  s.queue.online();
  assert.equal(s.sent.length, 1);
  await s.answer(0, LOCAL);
  s.queue.online();
  assert.equal(s.sent.length, 2);
  assert.deepEqual(s.delays(), []);
});

test('a session error or a conflict waits for the user', async () => {
  for (const outcome of [SESSION, CONFLICT]) {
    const s = setup();
    s.queue.request();
    await s.answer(0, outcome);
    s.queue.online();
    assert.deepEqual(s.delays(), []);
    assert.equal(s.sent.length, 1);
    s.queue.retry();
    assert.equal(s.sent.length, 2);
  }
});

test('nothing is sent when there is nothing unsaved', async () => {
  const s = setup();
  s.queue.request();
  await s.answer(0, SAVED);
  s.queue.retry();
  s.queue.online();
  assert.equal(s.sent.length, 1);
});

test('a stale base is resent with the newest content, and not forever', async () => {
  const s = setup();
  s.queue.request();
  s.edit('v2');
  await s.answer(0, RESEND);
  assert.equal(s.sent[1].value, 'v2');
  await s.answer(1, RESEND);
  await s.answer(2, RESEND);
  assert.equal(s.sent.length, 3);
  assert.deepEqual(s.delays(), [15e3]);
});

test('leaving the page sends the newest edit even over a running request', async () => {
  const s = setup();
  s.queue.request();
  s.edit('v2');
  s.queue.flush();
  assert.deepEqual(s.sent.map((c) => [c.value, c.keepalive]), [['v1', false], ['v2', true]]);
  // The page survived (only hidden) and the overlapping request was refused: the queue goes on.
  await s.answer(1, LOCAL);
  assert.deepEqual(s.settled, []);
  await s.answer(0, SAVED);
  assert.equal(s.sent[2].value, 'v2');
});

test('after unmount the last edit still goes out, and nothing retries', async () => {
  const s = setup();
  s.queue.request();
  s.edit('v2');
  s.queue.dispose();
  assert.equal(s.sent.length, 1);
  await s.answer(0, SAVED);
  assert.equal(s.sent[1].value, 'v2');
  await s.answer(1, LOCAL);
  assert.deepEqual(s.delays(), []);
  s.queue.online();
  s.queue.request();
  s.queue.retry();
  assert.equal(s.sent.length, 2);
});

test('unmount cancels a waiting retry and sends once with keepalive', async () => {
  const s = setup();
  s.queue.request();
  await s.answer(0, LOCAL);
  s.queue.dispose();
  assert.deepEqual(s.delays(), []);
  assert.deepEqual(s.sent[1].keepalive, true);
});

test('cancel drops the retry and any waiting resend', async () => {
  const s = setup();
  s.queue.request();
  s.edit('v2');
  s.queue.request();
  s.queue.cancel();
  await s.answer(0, LOCAL);
  assert.equal(s.sent.length, 1);
  assert.deepEqual(s.delays(), []);
});

test('without a server version the page-hide save waits, so the older one cannot land last', async () => {
  const s = setup();
  s.forgetVersion();
  s.queue.request();
  s.edit('v2');
  s.queue.flush();
  assert.deepEqual(s.sent.map((c) => c.value), ['v1'], 'the server could not tell the order');
  await s.answer(0, SAVED);
  assert.deepEqual(s.sent.map((c) => c.value), ['v1', 'v2']);
  await s.answer(1, SAVED);
  assert.deepEqual(s.settled, ['v1:saved', 'v2:saved']);
});
