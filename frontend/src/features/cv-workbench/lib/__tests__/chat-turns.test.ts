import assert from 'node:assert/strict';
import test from 'node:test';
import { createChatTurns } from '../chat-turns.ts';

test('a stopped turn that ends late does not end the one that followed', () => {
  const turns = createChatTurns();
  const first = turns.start();
  turns.stop();
  assert.equal(first.signal.aborted, true);
  assert.equal(turns.isRunning(), false);

  const second = turns.start();
  assert.equal(turns.finish(first), false);
  assert.equal(turns.isRunning(), true, 'so the running chat is not replaced by the stored one');
  assert.equal(second.signal.aborted, false);
  assert.equal(turns.finish(second), true);
  assert.equal(turns.isRunning(), false);
});

test('stopping with nothing running does nothing', () => {
  const turns = createChatTurns();
  turns.stop();
  assert.equal(turns.isRunning(), false);
});
