import assert from 'node:assert/strict';
import test from 'node:test';

import type { CoverLetterDetail } from '@/contracts/cover-letter.contract';

import { isNewLetterDraft, letterOf, pickStoredOrDraft, type LetterDraft } from '../letter-draft.ts';

const letter = (over: Partial<CoverLetterDetail> = {}): CoverLetterDetail => ({
  id: 'doc-1',
  docType: 'cover_letter',
  title: 'Letter',
  slug: 'letter',
  templateId: 'harvard-ats-clean',
  content: {
    sender: { fullName: 'A', title: '', email: '', phone: '', location: '', website: '' },
    recipient: { name: '', title: '', company: '', address: '' },
    date: '',
    subject: '',
    greeting: '',
    paragraphs: ['stored'],
    signOff: '',
  },
  isPublic: false,
  createdAt: '2026-12-25T10:00:00.000Z',
  updatedAt: '2026-12-25T10:00:00.000Z',
  ...over,
});
const withText = (text: string) => ({ ...letter().content, paragraphs: [text] });
const draft = (over: Partial<LetterDraft> = {}): LetterDraft => ({
  ...letter({ content: withText('typed') }),
  draftSavedAt: '2026-12-25T10:05:00.000Z',
  pending: true,
  ...over,
});

test('a newer draft with other text wins and must be saved', () => {
  const picked = pickStoredOrDraft(letter(), draft());
  assert.equal(picked.isRecovered, true);
  assert.deepEqual(picked.letter.content.paragraphs, ['typed']);
});

test('the stored copy wins over an older draft, a draft of the same age and one of another letter', () => {
  for (const other of [
    null,
    draft({ draftSavedAt: '2026-12-25T09:00:00.000Z' }),
    draft({ draftSavedAt: letter().updatedAt }),
    draft({ id: 'doc-2' }),
    draft({ draftSavedAt: 'not a date' }),
    { ...draft(), content: undefined } as unknown as LetterDraft,
  ]) {
    const picked = pickStoredOrDraft(letter(), other);
    assert.equal(picked.isRecovered, false);
    assert.deepEqual(picked.letter, letter());
  }
});

test('unsaved edits of the stored version win although this clock runs behind the server', () => {
  const behind = { draftSavedAt: '2026-12-25T09:59:00.000Z', basedOn: letter().updatedAt };
  assert.equal(pickStoredOrDraft(letter(), draft(behind)).isRecovered, true);
  assert.equal(pickStoredOrDraft(letter(), draft({ ...behind, pending: false })).isRecovered, false);
  const changedSince = letter({ updatedAt: '2026-12-25T10:01:00.000Z' });
  assert.equal(pickStoredOrDraft(changedSince, draft(behind)).isRecovered, false);
});

test('letterOf leaves the bookkeeping out', () => {
  assert.deepEqual(letterOf(draft({ content: letter().content, isNew: true, basedOn: 'x' })), letter());
});

test('a newer draft that says the same is not saved again', () => {
  assert.equal(pickStoredOrDraft(letter(), draft({ content: letter().content })).isRecovered, false);
  const reordered = Object.fromEntries(Object.entries(letter().content).reverse());
  assert.equal(
    pickStoredOrDraft(letter(), draft({ content: reordered as CoverLetterDetail['content'] })).isRecovered,
    false,
  );
  assert.equal(pickStoredOrDraft(letter(), draft({ content: withText('stored more') })).isRecovered, true);
});

test('a recovered draft takes the title and design too, and keeps the stored rest', () => {
  const { letter: picked } = pickStoredOrDraft(
    letter({ slug: 'renamed' }),
    draft({ title: 'Mine', slug: 'old' }),
  );
  assert.equal(picked.title, 'Mine');
  assert.equal(picked.slug, 'renamed');
});

test('a draft of the old editor counts by its updatedAt', () => {
  const old = { ...letter({ content: withText('typed'), updatedAt: '2026-12-25T11:00:00.000Z' }) };
  assert.equal(pickStoredOrDraft(letter(), old).isRecovered, true);
});

test('only drafts that never became a document open as a new letter', () => {
  assert.equal(isNewLetterDraft(draft({ id: 'local', isNew: true })), true);
  assert.equal(isNewLetterDraft(letter({ id: '00000000-0000-0000-0000-000000000099' })), true);
  assert.equal(isNewLetterDraft(letter()), false);
  assert.equal(isNewLetterDraft(null), false);
});
