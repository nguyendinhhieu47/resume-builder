import assert from 'node:assert/strict';
import test from 'node:test';

import {
  activityToEvent,
  createActivityPoller,
  type AgentActivity,
  type AgentActivityPage,
} from '../agent-activity-poller.ts';

const entry = (id: string, createdAt: string, over: Partial<AgentActivity> = {}): AgentActivity => ({
  id,
  toolName: 'patch_document_content',
  targetId: '11111111-1111-4111-8111-111111111111',
  status: 'ok',
  createdAt,
  ...over,
});

function harness(pages: AgentActivityPage[], opts: { visible?: boolean } = {}) {
  let clock = 0;
  let visible = opts.visible ?? true;
  const timers: { cb: () => void; ms: number }[] = [];
  const sinces: (string | undefined)[] = [];
  const events: AgentActivity[] = [];
  let visibilityCb: (() => void) | null = null;
  let call = 0;

  const poller = createActivityPoller({
    fetchActivity: async (since) => {
      sinces.push(since);
      return pages[Math.min(call++, pages.length - 1)];
    },
    onEvent: (e) => events.push(e),
    now: () => clock,
    schedule: (cb, ms) => {
      timers.push({ cb, ms });
      return timers.length;
    },
    isVisible: () => visible,
    subscribeVisibility: (cb) => {
      visibilityCb = cb;
      return () => {
        visibilityCb = null;
      };
    },
  });

  const flush = () => new Promise((r) => setImmediate(r));
  return {
    poller,
    timers,
    sinces,
    events,
    flush,
    advance: (ms: number) => {
      clock += ms;
    },
    setVisible: (v: boolean) => {
      visible = v;
      visibilityCb?.();
    },
    fireLastTimer: () => timers[timers.length - 1].cb(),
  };
}

test('emits events and advances the since cursor', async () => {
  const h = harness([
    { items: [entry('a', '2026-12-18T10:00:01Z')], nextSince: '2026-12-18T10:00:01Z' },
    { items: [entry('b', '2026-12-18T10:00:07Z')], nextSince: '2026-12-18T10:00:07Z' },
  ]);
  h.poller.start();
  await h.flush();
  assert.deepEqual(h.sinces, [undefined]);
  assert.equal(h.events.length, 1);
  assert.equal(h.timers.at(-1)?.ms, 5000);

  h.advance(5000);
  h.fireLastTimer();
  await h.flush();
  assert.deepEqual(h.sinces, [undefined, '2026-12-18T10:00:01Z']);
  assert.deepEqual(
    h.events.map((e) => e.id),
    ['a', 'b']
  );
  h.poller.stop();
});

test('switches to the idle interval after 120s without events', async () => {
  const h = harness([{ items: [], nextSince: 'cursor' }]);
  h.poller.start();
  await h.flush();
  assert.equal(h.timers.at(-1)?.ms, 5000);

  h.advance(119_000);
  h.fireLastTimer();
  await h.flush();
  assert.equal(h.timers.at(-1)?.ms, 5000);

  h.advance(1_000);
  h.fireLastTimer();
  await h.flush();
  assert.equal(h.timers.at(-1)?.ms, 30000);
  h.poller.stop();
});

test('does not poll while hidden and resumes immediately when visible', async () => {
  const h = harness([{ items: [], nextSince: 'cursor' }], { visible: false });
  h.poller.start();
  await h.flush();
  assert.equal(h.sinces.length, 0);
  assert.equal(h.timers.length, 0);

  h.setVisible(true);
  await h.flush();
  assert.equal(h.sinces.length, 1);
  assert.equal(h.timers.at(-1)?.ms, 5000);

  // A timer firing while hidden must not fetch or reschedule.
  const before = h.timers.length;
  h.setVisible(false);
  h.fireLastTimer();
  await h.flush();
  assert.equal(h.sinces.length, 1);
  assert.equal(h.timers.length, before);
  h.poller.stop();
});

test('backs off to the max interval on persistent errors and resets on success', async () => {
  const clock = 0;
  const timers: { cb: () => void; ms: number }[] = [];
  let fail = true;
  const poller = createActivityPoller({
    fetchActivity: async () => {
      if (fail) throw new Error('boom');
      return { items: [], nextSince: 'cursor' };
    },
    onEvent: () => {},
    now: () => clock,
    schedule: (cb, ms) => timers.push({ cb, ms }),
    isVisible: () => true,
    subscribeVisibility: () => () => {},
  });
  const flush = () => new Promise((r) => setImmediate(r));
  poller.start();
  await flush();
  assert.equal(timers.at(-1)?.ms, 30000);

  fail = false;
  timers.at(-1)?.cb();
  await flush();
  assert.equal(timers.at(-1)?.ms, 5000);
  poller.stop();
});

test('stop prevents further polling', async () => {
  const h = harness([{ items: [], nextSince: 'cursor' }]);
  h.poller.start();
  await h.flush();
  h.poller.stop();
  h.fireLastTimer();
  await h.flush();
  assert.equal(h.sinces.length, 1);
});

test('activityToEvent maps only successful document writes', () => {
  const ok = activityToEvent(entry('a', '2026-12-18T10:00:00Z', { clientName: 'claude-code' }));
  assert.equal(ok?.type, 'document.updated');
  assert.equal(ok?.documentId, '11111111-1111-4111-8111-111111111111');
  assert.equal(ok?.clientName, 'claude-code');
  assert.equal(activityToEvent(entry('b', 'x', { status: 'error' })), null);
  assert.equal(activityToEvent(entry('c', 'x', { toolName: 'get_document' })), null);
  assert.equal(activityToEvent(entry('d', 'x', { targetId: null })), null);
});
