import assert from 'node:assert/strict';
import test from 'node:test';

import { sharedSubscription } from '../shared-subscription.ts';

test('however many ask, the listeners are added once and removed with the last one', () => {
  const log: string[] = [];
  const watch = sharedSubscription(() => {
    log.push('start');
    return () => void log.push('stop');
  });
  const first = watch();
  const second = watch();
  first();
  first();
  assert.deepEqual(log, ['start']);
  second();
  assert.deepEqual(log, ['start', 'stop']);
  watch();
  assert.deepEqual(log, ['start', 'stop', 'start']);
});
