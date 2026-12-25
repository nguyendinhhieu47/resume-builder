import assert from 'node:assert/strict';
import test from 'node:test';
import type { CvVersionSnapshot } from '../../../../contracts/cv.contract.ts';
import {
  WORKSPACE_KEYS,
  clearAllWorkspaceClientData,
  clearGuestWorkspaceClientData,
  readScopedRaw,
  writeScopedJson,
  writeScopedRaw,
} from '../../../../lib/workspace/storage.ts';
import { withBrowser } from '../../../../lib/workspace/__tests__/browser-env.ts';
import {
  MAX_VERSION_SNAPSHOTS,
  addVersionSnapshot,
  loadLegacyVersions,
  loadVersions,
} from '../version-store.ts';

function snap(id: string, over: Partial<CvVersionSnapshot> = {}): CvVersionSnapshot {
  return {
    id,
    label: id,
    templateId: 't',
    content: { personalInfo: { fullName: id } },
    createdAt: '2026-12-01T00:00:00.000Z',
    ...over,
  } as unknown as CvVersionSnapshot;
}

const ids = (list: CvVersionSnapshot[]) => list.map((v) => v.id);

test('snapshots of CV A never appear for CV B', async () => {
  await withBrowser('', () => {
    assert.equal(addVersionSnapshot('A', snap('a1')), true);
    assert.equal(addVersionSnapshot('B', snap('b1')), true);
    assert.deepEqual(ids(loadVersions('A')), ['a1']);
    assert.deepEqual(ids(loadVersions('B')), ['b1']);
    assert.deepEqual(loadVersions('C'), []);
  });
});

test('a list holds at most 30 snapshots, newest first', async () => {
  await withBrowser('', () => {
    for (let i = 1; i <= MAX_VERSION_SNAPSHOTS + 2; i++) addVersionSnapshot('A', snap(`s${i}`));
    const list = ids(loadVersions('A'));
    assert.equal(MAX_VERSION_SNAPSHOTS, 30);
    assert.equal(list.length, 30);
    assert.equal(list[0], 's32');
    assert.equal(list.at(-1), 's3');
  });
});

test('the old shared list is returned as legacy and never rewritten or deleted', async () => {
  await withBrowser('', () => {
    const raw = JSON.stringify([snap('old1'), snap('old2')]);
    writeScopedRaw(WORKSPACE_KEYS.versions, raw);
    addVersionSnapshot('A', snap('a1'));
    assert.deepEqual(ids(loadLegacyVersions()), ['old1', 'old2']);
    assert.deepEqual(ids(loadVersions('A')), ['a1']);
    assert.equal(readScopedRaw(WORKSPACE_KEYS.versions), raw);
  });
});

test('malformed storage gives an empty list and malformed entries are skipped', async () => {
  await withBrowser('', () => {
    for (const raw of ['{oops', '{"a":1}', 'null', '"x"']) {
      writeScopedRaw(WORKSPACE_KEYS.versions, raw);
      assert.deepEqual(loadLegacyVersions(), []);
    }
    writeScopedJson(WORKSPACE_KEYS.versions, [null, 7, { id: 'x' }, snap('good')]);
    assert.deepEqual(ids(loadLegacyVersions()), ['good']);
  });
});

test('a failed write returns false and the snapshot is not listed', async () => {
  await withBrowser('', ({ localStorage }) => {
    addVersionSnapshot('A', snap('a1'));
    localStorage.full = true;
    assert.equal(addVersionSnapshot('A', snap('a2')), false);
    assert.deepEqual(ids(loadVersions('A')), ['a1']);
  });
});

test('clearing the guest session or signing out removes the snapshots', async () => {
  for (const clear of [clearGuestWorkspaceClientData, clearAllWorkspaceClientData]) {
    await withBrowser('', ({ localStorage }) => {
      addVersionSnapshot('A', snap('a1'));
      clear();
      assert.deepEqual(loadVersions('A'), []);
      // Only the number of the next guest, who is somebody else.
      assert.deepEqual([localStorage.length, localStorage.key(0)], [1, 'ezcv_visitor_v1']);
    });
  }
});
