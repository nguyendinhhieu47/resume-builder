import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { NO_FAILURE, afterCount, afterRetry } from '../pdf-live-canvas/failure-alert.ts';

describe('failure alert', () => {
  it('announces the first failure, and not the ones that typing brings', () => {
    let state = afterCount(NO_FAILURE, 1);
    assert.equal(state.alerts, 1);
    for (let count = 2; count < 10; count += 1) state = afterCount(state, count);
    assert.equal(state.alerts, 1);
  });

  it('announces every retry that failed, when it has failed', () => {
    let state = afterRetry(afterCount(NO_FAILURE, 1));
    assert.equal(state.isRetrying, true);
    assert.equal(state.alerts, 1);
    state = afterCount(state, 2);
    assert.equal(state.isRetrying, false);
    assert.equal(state.alerts, 2);
    assert.equal(afterCount(state, 3).alerts, 2);
  });

  it('announces a new failure after things went well', () => {
    const recovered = afterCount(afterRetry(afterCount(NO_FAILURE, 1)), 0);
    assert.equal(recovered.isRetrying, false);
    assert.equal(recovered.alerts, 1);
    assert.equal(afterCount(recovered, 1).alerts, 2);
  });
});
