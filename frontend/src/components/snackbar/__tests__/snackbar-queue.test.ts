import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { createSnackbarQueue } from '../snackbar-queue.ts';

const message = (text: string) => ({ text, closeLabel: 'Close' });
const texts = (queue: ReturnType<typeof createSnackbarQueue>) =>
  queue.getSnapshot().map((item) => item.text);

describe('createSnackbarQueue', () => {
  it('shows only maxVisible messages and keeps the rest waiting', () => {
    const queue = createSnackbarQueue();
    queue.add(message('a'));
    queue.add(message('b'));
    assert.deepEqual(texts(queue), ['a']);

    const two = createSnackbarQueue({ maxVisible: 2 });
    for (const text of ['a', 'b', 'c']) two.add(message(text));
    assert.deepEqual(texts(two), ['a', 'b']);
  });

  it('promotes the next message when the visible one closes', () => {
    const queue = createSnackbarQueue();
    const first = queue.add(message('a'));
    queue.add(message('b'));
    queue.close(first);
    assert.deepEqual(texts(queue), ['b']);
  });

  it('drops a waiting message that is closed', () => {
    const queue = createSnackbarQueue();
    const first = queue.add(message('a'));
    const second = queue.add(message('b'));
    queue.close(second);
    queue.close(first);
    assert.deepEqual(texts(queue), []);
  });

  it('gives every message its own id', () => {
    const queue = createSnackbarQueue();
    assert.notEqual(queue.add(message('a')), queue.add(message('a')));
  });

  it('ignores an unknown id', () => {
    const queue = createSnackbarQueue();
    queue.add(message('a'));
    const before = queue.getSnapshot();
    let calls = 0;
    queue.subscribe(() => calls++);
    queue.close('nope');
    assert.equal(queue.getSnapshot(), before);
    assert.equal(calls, 0);
  });

  it('tells subscribers about add and close until they unsubscribe', () => {
    const queue = createSnackbarQueue();
    let calls = 0;
    const unsubscribe = queue.subscribe(() => calls++);
    const id = queue.add(message('a'));
    assert.equal(calls, 1);
    queue.close(id);
    assert.equal(calls, 2);
    unsubscribe();
    queue.add(message('b'));
    assert.equal(calls, 2);
  });

  it('returns the same snapshot until something visible changes', () => {
    const queue = createSnackbarQueue();
    assert.equal(queue.getSnapshot(), queue.getSnapshot());
    queue.add(message('a'));
    const shown = queue.getSnapshot();
    assert.equal(queue.getSnapshot(), shown);
    // A message that only joins the line leaves the visible list as it was.
    queue.add(message('b'));
    assert.equal(queue.getSnapshot(), shown);
  });

  it('times a message out after 5s, or at least 10s when it has an action', () => {
    const timeout = (extra: { actionLabel?: string; timeoutMs?: number }) => {
      const queue = createSnackbarQueue();
      queue.add({ ...message('a'), ...extra });
      return queue.getSnapshot()[0].timeoutMs;
    };
    assert.equal(timeout({}), 5000);
    assert.equal(timeout({ timeoutMs: 3000 }), 3000);
    assert.equal(timeout({ actionLabel: 'Undo' }), 10000);
    assert.equal(timeout({ actionLabel: 'Undo', timeoutMs: 3000 }), 10000);
    assert.equal(timeout({ actionLabel: 'Undo', timeoutMs: 20000 }), 20000);
  });

  describe('onDismiss', () => {
    const withCalls = (queue: ReturnType<typeof createSnackbarQueue>, name: string, calls: string[]) =>
      queue.add({
        ...message(name),
        actionLabel: 'Undo',
        onAction: () => calls.push(`${name}: action`),
        onDismiss: () => calls.push(`${name}: dismiss`),
      });

    it('runs once when the message closes, by its button or by itself', () => {
      const queue = createSnackbarQueue();
      const calls: string[] = [];
      const id = withCalls(queue, 'a', calls);
      queue.close(id);
      queue.close(id);
      assert.deepEqual(calls, ['a: dismiss']);
    });

    it('does not run after the action, and the action runs once', () => {
      const queue = createSnackbarQueue();
      const calls: string[] = [];
      const id = withCalls(queue, 'a', calls);
      queue.act(id);
      queue.act(id);
      queue.close(id);
      assert.deepEqual(calls, ['a: action']);
      assert.deepEqual(texts(queue), []);
    });

    it('runs for a message that closes while it still waits its turn', () => {
      const queue = createSnackbarQueue();
      const calls: string[] = [];
      withCalls(queue, 'a', calls);
      queue.close(withCalls(queue, 'b', calls));
      assert.deepEqual(calls, ['b: dismiss']);
      assert.deepEqual(texts(queue), ['a']);
    });

    it('may add another message', () => {
      const queue = createSnackbarQueue();
      const id = queue.add({ ...message('a'), onDismiss: () => queue.add(message('b')) });
      queue.close(id);
      assert.deepEqual(texts(queue), ['b']);
    });
  });
});
