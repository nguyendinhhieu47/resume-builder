import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { createSnackbarQueue } from '../../../../components/snackbar/snackbar-queue.ts';
import { createUndoableDeletes } from '../undoable-deletes.ts';

const settle = () => new Promise((resolve) => setTimeout(resolve));
const texts = { text: 'Deleted', undoLabel: 'Undo', closeLabel: 'Close' };

function setup(remove: (id: string) => Promise<void> = async () => {}) {
  const queue = createSnackbarQueue();
  const removed: string[] = [];
  const log: string[] = [];
  let hidden: readonly string[] = [];
  const deletes = createUndoableDeletes({
    snackbars: queue,
    remove: (id) => {
      removed.push(id);
      return remove(id);
    },
    onHiddenChange: (ids) => (hidden = [...ids]),
    onDeleted: (id) => log.push(`deleted ${id}`),
    onFailed: (id) => log.push(`failed ${id}`),
  });
  return { queue, deletes, removed, log, hidden: () => hidden, shown: () => queue.getSnapshot()[0]?.id };
}

describe('createUndoableDeletes', () => {
  it('hides at once and deletes when the message goes away', async () => {
    const s = setup();
    s.deletes.start('a', texts);
    assert.deepEqual(s.hidden(), ['a']);
    assert.deepEqual(s.removed, []);

    s.queue.close(s.shown());
    assert.deepEqual(s.removed, ['a']);
    assert.deepEqual(s.hidden(), ['a']);
    await settle();
    assert.deepEqual(s.log, ['deleted a']);
    assert.deepEqual(s.hidden(), []);
  });

  it('never deletes after undo, not even when the page is left', async () => {
    const s = setup();
    s.deletes.start('a', texts);
    s.queue.act(s.shown());
    assert.deepEqual(s.hidden(), []);
    s.deletes.finish();
    await settle();
    assert.deepEqual(s.removed, []);
  });

  it('gives two deletes in a row an undo each', async () => {
    const s = setup();
    s.deletes.start('a', texts);
    s.deletes.start('b', texts);
    assert.deepEqual(s.hidden(), ['a', 'b']);
    s.queue.close(s.shown());
    s.queue.act(s.shown());
    await settle();
    assert.deepEqual(s.removed, ['a']);
    assert.deepEqual(s.hidden(), []);
  });

  it('asks once for one item, however often delete is pressed', async () => {
    const s = setup();
    s.deletes.start('a', texts);
    s.deletes.start('a', texts);
    s.queue.close(s.shown());
    s.deletes.start('a', texts);
    assert.equal(s.shown(), undefined);
    await settle();
    assert.deepEqual(s.removed, ['a']);
  });

  it('carries out all waiting deletes when the page is left, and takes their undo away', () => {
    const s = setup();
    s.deletes.start('a', texts);
    s.deletes.start('b', texts);
    s.deletes.finish();
    // Before any promise settles: a page that closes runs nothing later.
    assert.deepEqual(s.removed, ['a', 'b']);
    assert.equal(s.shown(), undefined);
    s.deletes.finish();
    assert.deepEqual(s.removed, ['a', 'b']);
  });

  it('shows the item again when the delete fails, and can be tried again', async () => {
    let isDown = true;
    const s = setup(async () => {
      if (isDown) throw new Error('offline');
    });
    s.deletes.start('a', texts);
    s.queue.close(s.shown());
    await settle();
    assert.deepEqual(s.log, ['failed a']);
    assert.deepEqual(s.hidden(), []);

    isDown = false;
    s.deletes.start('a', texts);
    s.queue.close(s.shown());
    await settle();
    assert.deepEqual(s.log, ['failed a', 'deleted a']);
  });
});
