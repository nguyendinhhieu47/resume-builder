import assert from 'node:assert/strict';
import test from 'node:test';
import {
  MAX_VERSION_SNAPSHOTS,
  WORKSPACE_KEYS,
  documentScopedKey,
  moveDocumentScopedData,
  readScopedJson,
  readScopedRaw,
  writeScopedJson,
  writeScopedRaw,
} from '../storage.ts';
import { withBrowser } from './browser-env.ts';

const versionsOf = (id: string) => documentScopedKey(WORKSPACE_KEYS.documentVersions, id);
const jdOf = (id: string) => documentScopedKey(WORKSPACE_KEYS.documentTargetJd, id);

test('a scoped write reports whether the browser stored it', async () => {
  await withBrowser('', ({ localStorage }) => {
    assert.equal(writeScopedJson('k', 1), true);
    localStorage.full = true;
    assert.equal(writeScopedJson('k', 2), false);
    assert.equal(readScopedJson('k', 0), 1);
  });
  assert.equal(writeScopedRaw('k', 'no browser'), false);
});

test('moving a document carries its snapshots, job description, chat and draft', async () => {
  await withBrowser('', () => {
    writeScopedJson(versionsOf('old'), [{ id: 'v1' }]);
    writeScopedRaw(jdOf('old'), 'jd text');
    writeScopedJson(WORKSPACE_KEYS.aiChatHistory, { old: ['hi'], other: ['x'] });
    writeScopedJson(WORKSPACE_KEYS.activeDraft, { id: 'old', title: 'T' });

    moveDocumentScopedData('old', 'new');

    assert.deepEqual(readScopedJson(versionsOf('new'), null), [{ id: 'v1' }]);
    assert.equal(readScopedRaw(jdOf('new')), 'jd text');
    assert.equal(readScopedRaw(versionsOf('old')), null);
    assert.equal(readScopedRaw(jdOf('old')), null);
    assert.deepEqual(readScopedJson(WORKSPACE_KEYS.aiChatHistory, null), { new: ['hi'], other: ['x'] });
    assert.deepEqual(readScopedJson(WORKSPACE_KEYS.activeDraft, null), { id: 'new', title: 'T' });
  });
});

test('when both ids hold data, versions and chats are joined and the open CV\'s text wins', async () => {
  await withBrowser('', () => {
    const v = (id: string, day: number) => ({ id, createdAt: `2026-12-0${day}T00:00:00.000Z` });
    writeScopedJson(versionsOf('old'), [v('late', 4), v('both', 2)]);
    writeScopedJson(versionsOf('new'), [v('mid', 3), v('both', 2), v('first', 1)]);
    writeScopedRaw(jdOf('old'), 'revised jd');
    writeScopedRaw(jdOf('new'), 'jd moved by the import');
    writeScopedJson(WORKSPACE_KEYS.aiChatHistory, {
      old: [{ id: 'm1' }, { id: 'm2' }],
      new: [{ id: 'm0' }, { id: 'm1' }],
    });
    writeScopedJson(WORKSPACE_KEYS.activeDraft, { id: 'someone-else' });

    moveDocumentScopedData('old', 'new');

    const ids = readScopedJson<Array<{ id: string }>>(versionsOf('new'), []).map((x) => x.id);
    assert.deepEqual(ids, ['late', 'mid', 'both', 'first']);
    assert.equal(readScopedRaw(jdOf('new')), 'revised jd');
    assert.equal(readScopedRaw(versionsOf('old')), null);
    assert.equal(readScopedRaw(jdOf('old')), null);
    assert.deepEqual(readScopedJson(WORKSPACE_KEYS.aiChatHistory, null), {
      new: [{ id: 'm0' }, { id: 'm1' }, { id: 'm2' }],
    });
    assert.deepEqual(readScopedJson(WORKSPACE_KEYS.activeDraft, null), { id: 'someone-else' });
  });
});

test('a join that cannot be written leaves both ids as they were', async () => {
  await withBrowser('', ({ localStorage }) => {
    writeScopedJson(versionsOf('old'), [{ id: 'a' }]);
    writeScopedJson(versionsOf('new'), [{ id: 'b' }]);
    const realSet = localStorage.setItem.bind(localStorage);
    localStorage.setItem = (key, value) => {
      if (key.endsWith(':new')) throw new Error('full');
      realSet(key, value);
    };
    moveDocumentScopedData('old', 'new');
    assert.deepEqual(readScopedJson(versionsOf('old'), null), [{ id: 'a' }]);
    assert.deepEqual(readScopedJson(versionsOf('new'), null), [{ id: 'b' }]);
  });
});

test('a moved draft is based on the server copy it became', async () => {
  await withBrowser('', () => {
    writeScopedJson(WORKSPACE_KEYS.activeDraft, { id: 'old', serverUpdatedAt: null });
    moveDocumentScopedData('old', 'new', '2026-12-02T00:00:00.000Z');
    assert.deepEqual(readScopedJson(WORKSPACE_KEYS.activeDraft, null), {
      id: 'new',
      serverUpdatedAt: '2026-12-02T00:00:00.000Z',
    });
  });
});

test('a move that cannot be written keeps nothing half done and loses nothing', async () => {
  await withBrowser('', ({ localStorage }) => {
    writeScopedRaw(jdOf('old'), 'jd');
    const realSet = localStorage.setItem.bind(localStorage);
    localStorage.setItem = (key, value) => {
      if (key.endsWith(':new')) throw new Error('full');
      realSet(key, value);
    };
    moveDocumentScopedData('old', 'new');
    assert.equal(readScopedRaw(jdOf('old')), 'jd');
  });
});

test('joined versions keep the limit of one CV and drop the oldest', async () => {
  await withBrowser('', () => {
    const list = (prefix: string, minute: (i: number) => number) =>
      Array.from({ length: 20 }, (_, i) => ({
        id: `${prefix}${i}`,
        createdAt: new Date(Date.UTC(2026, 11, 1, 0, minute(i))).toISOString(),
      })).reverse();
    writeScopedJson(versionsOf('old'), list('old', (i) => i * 2 + 1));
    writeScopedJson(versionsOf('new'), list('new', (i) => i * 2));
    moveDocumentScopedData('old', 'new');
    const ids = readScopedJson<Array<{ id: string }>>(versionsOf('new'), []).map((v) => v.id);
    assert.equal(ids.length, MAX_VERSION_SNAPSHOTS);
    assert.deepEqual([ids[0], ids[1], ids.at(-1)], ['old19', 'new19', 'new5']);
  });
});
