import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { createSnackbarQueue } from '../../../../components/snackbar/snackbar-queue.ts';
import { createUndoableDeletes } from '../undoable-deletes.ts';

const settle = () => new Promise((resolve) => setTimeout(resolve));
const texts = { text: 'Deleted', undoLabel: 'Undo', closeLabel: 'Close' };

function setup(remove: (id: string) => Promise<void> = async () => {}, canWrite = true) {
  const queue = createSnackbarQueue();
  const removed: string[] = [];
  const log: string[] = [];
  let hidden: readonly string[] = [];
  /** What was written down for the next page. */
  const written = new Set<string>();
  /** What another page has deleted, or is deleting. */
  const taken = new Set<string>();
  const released: [string, boolean][] = [];
  const deletes = createUndoableDeletes({
    snackbars: queue,
    remove: (id) => {
      removed.push(id);
      return remove(id);
    },
    hold: (id) => {
      if (canWrite) written.add(id);
      return canWrite;
    },
    isStored: () => canWrite,
    release: (id, wasStored) => {
      released.push([id, wasStored]);
      written.delete(id);
      return !taken.has(id);
    },
    onHiddenChange: (ids) => (hidden = [...ids]),
    onDeleted: (id) => log.push(`deleted ${id}`),
    onFailed: (id) => log.push(`failed ${id}`),
    onUndone: (id) => log.push(`undone ${id}`),
    onTooLate: (id) => log.push(`too late ${id}`),
  });
  return { queue, deletes, removed, log, written, taken, released, hidden: () => hidden, shown: () => queue.getSnapshot()[0]?.id };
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

  it('lets the one who leaves wait until every delete is done, also those already running', async () => {
    const s = setup(() => new Promise((resolve) => setTimeout(resolve, 5)));
    s.deletes.start('a', texts);
    s.deletes.start('b', texts);
    s.queue.close(s.shown());
    await s.deletes.finish();
    assert.deepEqual(s.log.sort(), ['deleted a', 'deleted b']);
  });

  it('does not reject when a delete fails while leaving', async () => {
    const s = setup(() => Promise.reject(new Error('offline')));
    s.deletes.start('a', texts);
    await s.deletes.finish();
    assert.deepEqual(s.log, ['failed a']);
  });

  it('writes the waiting ones down while the page is hidden, and no longer', async () => {
    const s = setup();
    s.deletes.start('a', texts);
    s.deletes.start('b', texts);
    s.deletes.pageHidden();
    assert.deepEqual([...s.written], ['a', 'b']);
    s.deletes.pageShown();
    assert.deepEqual([...s.written], []);
    s.queue.act(s.shown());
    assert.deepEqual(s.hidden(), ['b']);
    assert.deepEqual(s.removed, []);
  });

  it('offers no undo for one that another page finished meanwhile', async () => {
    const s = setup();
    s.deletes.start('a', texts);
    s.deletes.pageHidden();
    s.taken.add('a');
    s.deletes.pageShown();
    assert.equal(s.shown(), undefined);
    await settle();
    assert.deepEqual(s.log, ['deleted a']);
    assert.deepEqual(s.hidden(), []);
    // It is done, so there is nothing left to ask for.
    assert.deepEqual(s.removed, []);
  });

  it('says that undo comes too late when another tab has deleted the item, and does not show it', async () => {
    const s = setup();
    s.deletes.start('a', texts);
    // The other tab was left, which carried out its delete. This one never wrote a note.
    s.taken.add('a');
    s.queue.act(s.shown());
    await s.deletes.finish();
    assert.deepEqual(s.log, ['too late a', 'deleted a']);
    assert.deepEqual(s.hidden(), []);
    assert.deepEqual(s.removed, []);
  });

  it('takes a note back once for each undo', () => {
    for (const isHidden of [false, true]) {
      const s = setup();
      s.deletes.start('a', texts);
      if (isHidden) s.deletes.pageHidden();
      s.queue.act(s.shown());
      assert.deepEqual(s.released, [['a', true]]);
    }
  });

  it('keeps the undo when nothing could be written down', () => {
    const s = setup(undefined, false);
    s.deletes.start('a', texts);
    s.deletes.pageHidden();
    s.deletes.pageShown();
    s.queue.act(s.shown());
    assert.deepEqual(s.hidden(), []);
    assert.deepEqual(s.removed, []);
    // That it is in no list says nothing: it was in none before.
    assert.deepEqual(s.released, [['a', false], ['a', false]]);
    assert.deepEqual(s.log, ['undone a']);
  });

  it('says when an item is taken back, and takes its note off whoever wrote it', () => {
    const s = setup();
    s.deletes.start('a', texts);
    // Another tab has the same item waiting and is hidden.
    s.written.add('a');
    s.queue.act(s.shown());
    assert.deepEqual(s.log, ['undone a']);
    assert.deepEqual([...s.written], []);
  });

  it('gives up its own delete when the item was taken back in another tab', async () => {
    for (const isHidden of [false, true]) {
      const s = setup();
      s.deletes.start('a', texts);
      s.deletes.start('b', texts);
      if (isHidden) s.deletes.pageHidden();
      s.deletes.undoneElsewhere('a');
      assert.deepEqual(s.hidden(), ['b']);
      if (isHidden) s.deletes.pageShown();
      await s.deletes.finish();
      assert.deepEqual(s.removed, ['b']);
      assert.deepEqual([...s.written], []);
      assert.deepEqual(s.log, ['deleted b']);
    }
  });

  it('does not mind news about an item it is not deleting', () => {
    const s = setup();
    s.deletes.undoneElsewhere('a');
    assert.deepEqual(s.hidden(), []);
    s.deletes.start('a', texts);
    s.queue.close(s.shown());
    s.deletes.undoneElsewhere('a');
    assert.deepEqual([s.removed, s.hidden()], [['a'], ['a']]);
  });
});
