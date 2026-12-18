import assert from 'node:assert/strict';
import test from 'node:test';
import { createDeltaBuffer } from '../delta-buffer.ts';

function manualScheduler() {
  const queue: Array<() => void> = [];
  return {
    schedule: (cb: () => void) => {
      queue.push(cb);
    },
    tick: () => queue.splice(0).forEach((cb) => cb()),
    pending: () => queue.length,
  };
}

test('coalesces many deltas into one flush per frame', () => {
  const sched = manualScheduler();
  const flushed: string[] = [];
  const buf = createDeltaBuffer((t) => flushed.push(t), sched.schedule);
  buf.push('Hel');
  buf.push('lo ');
  buf.push('world');
  assert.equal(sched.pending(), 1);
  assert.deepEqual(flushed, []);
  sched.tick();
  assert.deepEqual(flushed, ['Hello world']);
});

test('schedules a new frame for deltas arriving after a flush', () => {
  const sched = manualScheduler();
  const flushed: string[] = [];
  const buf = createDeltaBuffer((t) => flushed.push(t), sched.schedule);
  buf.push('a');
  sched.tick();
  buf.push('b');
  sched.tick();
  assert.deepEqual(flushed, ['a', 'b']);
});

test('flushNow drains synchronously and the stale frame is a no-op', () => {
  const sched = manualScheduler();
  const flushed: string[] = [];
  const buf = createDeltaBuffer((t) => flushed.push(t), sched.schedule);
  buf.push('x');
  buf.push('y');
  buf.flushNow();
  assert.deepEqual(flushed, ['xy']);
  sched.tick();
  assert.deepEqual(flushed, ['xy']);
});

test('flushNow with nothing buffered does not flush', () => {
  const flushed: string[] = [];
  const buf = createDeltaBuffer((t) => flushed.push(t), (cb) => cb());
  buf.flushNow();
  assert.deepEqual(flushed, []);
});

test('ignores empty deltas', () => {
  const sched = manualScheduler();
  const buf = createDeltaBuffer(() => {}, sched.schedule);
  buf.push('');
  assert.equal(sched.pending(), 0);
});
