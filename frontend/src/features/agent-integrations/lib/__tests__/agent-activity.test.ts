import assert from 'node:assert/strict';
import test from 'node:test';
import { describeActivity } from '../agent-activity.ts';

const entry = { toolName: 'patch_document_content', status: 'ok', targetId: 'd1', versionId: 'v1' };

test('describeActivity: a successful edit with a snapshot can be undone', () => {
  assert.deepEqual(describeActivity(entry), {
    action: 'patch_document_content',
    tone: 'edit',
    restore: { documentId: 'd1', versionId: 'v1' },
  });
});

test('describeActivity: nothing to restore without both the document and the snapshot', () => {
  assert.equal(describeActivity({ ...entry, versionId: null }).restore, null);
  assert.equal(describeActivity({ ...entry, targetId: undefined }).restore, null);
});

test('describeActivity: a failed call is told apart from an edit', () => {
  assert.equal(describeActivity({ ...entry, status: 'error', versionId: null }).tone, 'failed');
});

test('describeActivity: reading is not shown as an edit', () => {
  assert.equal(describeActivity({ ...entry, toolName: 'export_document_pdf', versionId: null }).tone, 'read');
});

test('describeActivity: a tool this version does not know keeps no wording of its own', () => {
  assert.equal(describeActivity({ ...entry, toolName: 'brand_new_tool' }).action, null);
  assert.equal(describeActivity({ ...entry, toolName: 'toString' }).action, null);
});
