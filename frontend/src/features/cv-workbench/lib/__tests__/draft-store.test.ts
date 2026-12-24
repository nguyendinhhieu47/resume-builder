import assert from 'node:assert/strict';
import test from 'node:test';
import type { CvDetail } from '../../../../contracts/cv.contract.ts';
import { WORKSPACE_KEYS, readScopedJson, writeScopedJson } from '../../../../lib/workspace/storage.ts';
import { withBrowser } from '../../../../lib/workspace/__tests__/browser-env.ts';
import { documentFingerprint } from '../document-sync.ts';
import type { DraftRecord } from '../draft-recovery.ts';
import { resolveSourceImports } from '../../../../lib/workspace/__tests__/stub-browser.ts';

resolveSourceImports();
const { settleStoredDraft } = await import('../draft-store.ts');

const T1 = '2026-12-02T00:00:00.000Z';
const cv = (name: string, id = 'doc-1') =>
  ({ id, title: 'CV', templateId: 't', content: { personalInfo: { fullName: name } } }) as unknown as CvDetail;
const stored = () => readScopedJson<DraftRecord | null>(WORKSPACE_KEYS.activeDraft, null);

test('a save that lands after the editor closed settles its draft', async () => {
  await withBrowser('', () => {
    const fp = documentFingerprint(cv('One'));
    writeScopedJson(WORKSPACE_KEYS.activeDraft, {
      ...cv('One'),
      unsent: true,
      serverUpdatedAt: null,
      pendingWrites: [fp],
    });
    settleStoredDraft('doc-1', fp, T1);
    assert.deepEqual([stored()?.unsent, stored()?.serverUpdatedAt], [false, T1]);
  });
});

test('a draft with later edits, of another CV, or cleared is left alone', async () => {
  await withBrowser('', () => {
    const fp = documentFingerprint(cv('One'));
    settleStoredDraft('doc-1', fp, T1);
    assert.equal(stored(), null);
    for (const draft of [cv('Two'), cv('One', 'doc-2')]) {
      writeScopedJson(WORKSPACE_KEYS.activeDraft, { ...draft, unsent: true });
      settleStoredDraft('doc-1', fp, T1);
      assert.equal(stored()?.unsent, true);
    }
  });
});
