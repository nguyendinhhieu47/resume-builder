import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { createSerialWrites } from '../serial-writes.ts';

const settle = () => new Promise((resolve) => setTimeout(resolve));

describe('createSerialWrites', () => {
  it('sends the writes of one item one after the other', async () => {
    const writes = createSerialWrites();
    const log: string[] = [];
    let release = () => {};
    const first = writes.run('a', async () => {
      log.push('first starts');
      await new Promise<void>((resolve) => (release = resolve));
      log.push('first ends');
    });
    const second = writes.run('a', async () => void log.push('second'));
    const other = writes.run('b', async () => void log.push('other item'));
    await other;
    assert.deepEqual(log, ['first starts', 'other item']);
    release();
    await Promise.all([first, second]);
    assert.deepEqual(log, ['first starts', 'other item', 'first ends', 'second']);
  });

  it('says whether a newer write of the item is waiting', async () => {
    const writes = createSerialWrites();
    const first = writes.run('a', async () => 1);
    const second = writes.run('a', async () => 2);
    assert.deepEqual(await first, { result: 1, isLatest: false });
    assert.deepEqual(await second, { result: 2, isLatest: true });
  });

  it('goes on after a failure and reports it to its caller only', async () => {
    const writes = createSerialWrites();
    const first = writes.run('a', async () => {
      throw new Error('offline');
    });
    const second = writes.run('a', async () => 2);
    await assert.rejects(first, /offline/);
    assert.equal((await second).result, 2);
    assert.equal(writes.isIdle('a'), true);
    await settle();
  });
});
