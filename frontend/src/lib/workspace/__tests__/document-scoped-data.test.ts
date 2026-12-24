import assert from 'node:assert/strict';
import test from 'node:test';
import {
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

test('moving never overwrites data the target document already has', async () => {
  await withBrowser('', () => {
    writeScopedRaw(jdOf('old'), 'old jd');
    writeScopedRaw(jdOf('new'), 'new jd');
    writeScopedJson(WORKSPACE_KEYS.activeDraft, { id: 'someone-else' });
    moveDocumentScopedData('old', 'new');
    assert.equal(readScopedRaw(jdOf('new')), 'new jd');
    assert.equal(readScopedRaw(jdOf('old')), 'old jd');
    assert.deepEqual(readScopedJson(WORKSPACE_KEYS.activeDraft, null), { id: 'someone-else' });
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
