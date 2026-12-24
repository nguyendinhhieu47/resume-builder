import assert from 'node:assert/strict';
import test from 'node:test';
import {
  findDocumentMove,
  recordDocumentMoves,
  resolveMigratedDocumentId,
  subscribeDocumentMoves,
  type DocumentMove,
} from '../document-moves.ts';
import { clearGuestWorkspaceClientData } from '../storage.ts';
import { withBrowser } from './browser-env.ts';

const T1 = '2026-12-02T00:00:00.000Z';
const T2 = '2026-12-03T00:00:00.000Z';

test('subscribers hear about a new id at once, until they stop listening', async () => {
  await withBrowser('', () => {
    const heard: DocumentMove[][] = [];
    const stop = subscribeDocumentMoves((moves) => {
      assert.equal(resolveMigratedDocumentId('a1'), 'b1', 'already resolvable while told');
      heard.push(moves);
    });
    recordDocumentMoves([{ id: 'a1', to: 'b1', updatedAt: T1 }]);
    assert.deepEqual(heard, [[{ id: 'a1', to: 'b1', updatedAt: T1 }]]);
    stop();
    recordDocumentMoves([{ id: 'a2', to: 'b2', updatedAt: T1 }]);
    assert.equal(heard.length, 1);
  });
});

test('one failing subscriber does not keep the others from hearing it', async () => {
  await withBrowser('', () => {
    let heard = 0;
    const stops = [
      subscribeDocumentMoves(() => {
        throw new Error('x');
      }),
      subscribeDocumentMoves(() => void (heard += 1)),
    ];
    recordDocumentMoves([{ id: 'a3', to: 'b3', updatedAt: T1 }]);
    stops.forEach((stop) => stop());
    assert.equal(heard, 1);
  });
});

test('an old id still resolves after a reload and in another tab', async () => {
  await withBrowser('', ({ localStorage }) => {
    recordDocumentMoves([{ id: 'a4', to: 'b4', updatedAt: T1 }]);
    recordDocumentMoves([{ id: 'b4', to: 'c4', updatedAt: T2 }]);
    const [key] = [localStorage.key(0)!];
    assert.ok(key.startsWith('ezcv_guest:'), 'cleared with the rest of the guest data');
    // What another tab stored, unknown to this one's memory.
    const moves = JSON.parse(localStorage.getItem(key)!) as DocumentMove[];
    localStorage.setItem(key, JSON.stringify([...moves, { id: 'a5', to: 'b5', updatedAt: T1 }]));
    assert.deepEqual(findDocumentMove('a5'), { id: 'a5', to: 'b5', updatedAt: T1 });
    assert.deepEqual(findDocumentMove('a4'), { id: 'a4', to: 'c4', updatedAt: T2 });
  });
});

test('unknown, circular and malformed moves leave the id as it is', async () => {
  await withBrowser('', ({ localStorage }) => {
    assert.equal(findDocumentMove('zz'), null);
    recordDocumentMoves([
      { id: 'x', to: 'y', updatedAt: T1 },
      { id: 'y', to: 'x', updatedAt: T1 },
    ]);
    assert.ok(['x', 'y'].includes(resolveMigratedDocumentId('x')));
    localStorage.setItem(localStorage.key(0)!, '{"not":"a list"}');
    assert.equal(resolveMigratedDocumentId('zz'), 'zz');
  });
});

test('clearing the guest workspace forgets the moves', async () => {
  await withBrowser('', () => {
    recordDocumentMoves([{ id: 'a6', to: 'b6', updatedAt: T1 }]);
    clearGuestWorkspaceClientData();
    assert.equal(resolveMigratedDocumentId('a6'), 'a6');
  });
});
