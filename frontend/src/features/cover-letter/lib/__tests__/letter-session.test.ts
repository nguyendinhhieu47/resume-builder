import assert from 'node:assert/strict';
import test from 'node:test';

import type { CoverLetterDetail } from '../../../../contracts/cover-letter.contract.ts';
import { resolveSourceImports, stubBrowser } from '../../../../lib/workspace/__tests__/stub-browser.ts';

resolveSourceImports();
const { missingLetter, isSameLetter } = await import('../letter-session.ts');
const { createLetterRequests } = await import('../letter-requests.ts');
const { clearLetterDraft, readLetterDraft, readNewLetterDrafts, restoreLetterDraft, writeLetterDraft } = await import('../letter-draft-store.ts');
const { pickStoredOrDraft } = await import('../letter-draft.ts');
const { createWorkOwner } = await import('../../../../lib/workspace/work-owner.ts');

const ANN = { id: 'ann', rememberMe: true };
const at = (minute: number) => `2026-12-25T00:0${minute}:00.000Z`;
const letter = (id: string, greeting: string, minute = 1) =>
  ({
    id,
    title: 'Thư',
    updatedAt: at(minute),
    content: { sender: { fullName: 'Ann' }, greeting, paragraphs: [] },
  }) as unknown as CoverLetterDetail;

test('a guest who still has a copy is not sent to sign in, which would take it away', (t) => {
  stubBrowser(t);
  assert.ok(missingLetter('doc-1').signInHref);
  writeLetterDraft(createWorkOwner().scope(), letter('doc-1', 'bản duy nhất'), 'doc-1', { pending: false });
  const missing = missingLetter('doc-1');
  assert.equal(missing.draft?.content.greeting, 'bản duy nhất');
  assert.equal(missing.signInHref, undefined);
});

test('a signed-in person is not offered to sign in', (t) => {
  stubBrowser(t).signIn(ANN);
  assert.equal(missingLetter('doc-1').signInHref, undefined);
});

test('a kept copy belongs to whoever was here when it was read', async (t) => {
  const browser = stubBrowser(t);
  browser.signIn(ANN);
  writeLetterDraft(createWorkOwner().scope(), letter('doc-1', 'của Ann'), 'doc-1', { pending: false });
  const { draft, owner } = missingLetter('doc-1');
  browser.signIn(null);
  await assert.rejects(createLetterRequests(owner).create(draft!));
  assert.deepEqual(browser.requests, []);
});

test('an old message does not put older text over a newer draft', (t) => {
  stubBrowser(t);
  const scope = createWorkOwner().scope();
  writeLetterDraft(scope, letter('doc-1', 'mới', 2), 'doc-1', { pending: true });
  assert.equal(restoreLetterDraft(scope, letter('doc-1', 'cũ'), 'doc-1', at(0)), 'doc-1');
  assert.equal(readLetterDraft(scope, 'doc-1')?.content.greeting, 'mới');
});

test('an old message of a new letter opens the document it became', (t) => {
  stubBrowser(t);
  const scope = createWorkOwner().scope();
  writeLetterDraft(scope, letter('srv-1', 'đã lưu', 2), 'srv-1', { pending: false, cameFrom: 'uuid-1' });
  assert.equal(restoreLetterDraft(scope, letter('uuid-1', 'cũ'), undefined, undefined), 'srv-1');
  assert.deepEqual(readNewLetterDrafts(scope), []);
});

test('a draft that was cleared away comes back, but not over a newer document', (t) => {
  stubBrowser(t);
  const scope = createWorkOwner().scope();
  for (const documentId of [undefined, 'doc-1']) {
    clearLetterDraft(scope, documentId, 'uuid-1');
    restoreLetterDraft(scope, letter(documentId ?? 'uuid-1', 'của tôi', 1), documentId, at(0));
    const draft = readLetterDraft(scope, documentId, 'uuid-1');
    assert.equal(draft?.content.greeting, 'của tôi');
    assert.equal(draft?.pending, true);
  }
  const draft = readLetterDraft(scope, 'doc-1');
  const stored = (minute: number) => letter('doc-1', 'trên máy chủ', minute);
  assert.equal(pickStoredOrDraft(stored(0), draft).isRecovered, true);
  assert.equal(pickStoredOrDraft(stored(2), draft).isRecovered, false);
});

test('isSameLetter knows a letter by the id it had before it was saved', () => {
  const [first, saved, other] = [{ letter: letter('a', '') }, { letter: letter('b', ''), cameFrom: 'a' }, { letter: letter('c', '') }];
  assert.equal(isSameLetter(first, first), true);
  assert.equal(isSameLetter(first, saved), true);
  assert.equal(isSameLetter(saved, first), true);
  assert.equal(isSameLetter(saved, other), false);
});

test('letters of the old editor, which all had one id, get their own', (t) => {
  const { local } = stubBrowser(t);
  const old = letter('00000000-0000-0000-0000-000000000099', 'cũ');
  local.setItem('ezcv_guest:cover_letter_draft_v1', JSON.stringify(old));
  const [draft, ...others] = readNewLetterDrafts(createWorkOwner().scope());
  assert.deepEqual(others, []);
  assert.equal(draft?.content.greeting, 'cũ');
  assert.notEqual(draft?.id, old.id);
});
