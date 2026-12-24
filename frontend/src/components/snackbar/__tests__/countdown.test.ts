import assert from 'node:assert/strict';
import { beforeEach, describe, it, mock } from 'node:test';

import { createCountdown } from '../countdown.ts';

describe('createCountdown', () => {
  let calls = 0;
  const done = () => calls++;

  beforeEach(() => {
    calls = 0;
    mock.timers.reset();
    mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  });

  it('does not run until resumed', () => {
    createCountdown(5000, done);
    mock.timers.tick(20000);
    assert.equal(calls, 0);
  });

  it('keeps what is left when paused, however long the pause', () => {
    const countdown = createCountdown(5000, done);
    countdown.resume();
    mock.timers.tick(2000);
    countdown.pause();
    assert.equal(countdown.remaining(), 3000);
    mock.timers.tick(60000);
    assert.equal(countdown.remaining(), 3000);
    assert.equal(calls, 0);
  });

  it('spends only what is left after a resume', () => {
    const countdown = createCountdown(5000, done);
    countdown.resume();
    mock.timers.tick(2000);
    countdown.pause();
    countdown.resume();
    assert.equal(countdown.remaining(), 3000);
    mock.timers.tick(2999);
    assert.equal(calls, 0);
    mock.timers.tick(1);
    assert.equal(calls, 1);
    assert.equal(countdown.remaining(), 0);
  });

  it('takes a second pause or resume in a row as nothing new', () => {
    const countdown = createCountdown(5000, done);
    countdown.resume();
    mock.timers.tick(1000);
    countdown.resume();
    mock.timers.tick(1000);
    countdown.pause();
    mock.timers.tick(1000);
    countdown.pause();
    assert.equal(countdown.remaining(), 3000);
    countdown.resume();
    mock.timers.tick(3000);
    assert.equal(calls, 1);
  });

  it('never fires once stopped, paused or not', () => {
    const paused = createCountdown(5000, done);
    paused.resume();
    mock.timers.tick(1000);
    paused.pause();
    paused.stop();
    paused.resume();

    const running = createCountdown(5000, done);
    running.resume();
    running.stop();

    mock.timers.tick(20000);
    assert.equal(calls, 0);
  });
});
