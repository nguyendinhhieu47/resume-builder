import assert from 'node:assert/strict';
import test from 'node:test';

import type { CoverLetterDetail } from '../../../../contracts/cover-letter.contract.ts';
import { resolveSourceImports, stubBrowser } from '../../../../lib/workspace/__tests__/stub-browser.ts';
import type { StoredDocumentRecord } from '../../../../lib/workspace/types.ts';

resolveSourceImports();
const { openStoredLetter, forgetUnsentLetter } = await import('../letter-unsent.ts');
const { createLetterRequests } = await import('../letter-requests.ts');
const { readLetterDraft, writeLetterDraft } = await import('../letter-draft-store.ts');
const { createWorkOwner } = await import('../../../../lib/workspace/work-owner.ts');
const repo = await import('../../../../lib/workspace/documents-repo.ts');
const { moveDocumentScopedData } = await import('../../../../lib/workspace/storage.ts');

const ANN = { id: 'ann', username: 'ann', rememberMe: true };
const at = (minute: number) => `2026-12-25T00:0${minute}:00.000Z`;
const record = (greeting: string, minute: number, over: Partial<StoredDocumentRecord> = {}) =>
  ({
    id: 'doc-1',
    docType: 'cover_letter',
    title: 'Thư',
    slug: 'thu',
    templateId: 't',
    content: { sender: { fullName: 'Ann' }, greeting, paragraphs: [] },
    isPublic: false,
    createdAt: at(0),
    updatedAt: at(minute),
    ...over,
  }) as unknown as StoredDocumentRecord;
const typed = (greeting: string, minute: number) => record(greeting, minute) as unknown as CoverLetterDetail;
const unsentRecord = (greeting: string, minute: number, base: string | null) =>
  record(greeting, minute, { localEdit: { serverUpdatedAt: base } });
const scope = () => createWorkOwner().scope();
const open = (stored: StoredDocumentRecord) =>
  openStoredLetter(scope(), stored, 'doc-1', readLetterDraft(scope(), 'doc-1'));

test('edited offline here and then on the phone: the phone\'s letter opens, this one is offered', (t) => {
  stubBrowser(t).signIn(ANN);
  repo.saveLocalDocuments([unsentRecord('laptop', 2, at(1))]);
  const opened = open(record('phone', 3));
  assert.equal(opened.letter.content.greeting, 'phone');
  assert.equal(opened.isRecovered, false);
  assert.equal(opened.unsent?.draft.content.greeting, 'laptop');
});

test('the phone edit counts also when it was made before the offline edit nobody compared', (t) => {
  stubBrowser(t).signIn(ANN);
  repo.saveLocalDocuments([unsentRecord('laptop', 4, at(1))]);
  assert.equal(open(record('phone', 3)).letter.content.greeting, 'phone');
  writeLetterDraft(scope(), typed('laptop, typed on', 5), 'doc-1', { pending: true, basedOn: at(1) });
  const opened = open(record('phone', 3));
  assert.deepEqual(
    [opened.letter.content.greeting, opened.unsent?.draft.content.greeting],
    ['phone', 'laptop, typed on'],
  );
});

test('when nobody changed the letter since, the unsent text opens and is sent', (t) => {
  stubBrowser(t).signIn(ANN);
  // This clock is behind the server's.
  repo.saveLocalDocuments([unsentRecord('laptop', 1, at(3))]);
  const opened = open(record('before', 3));
  assert.deepEqual(
    [opened.letter.content.greeting, opened.isRecovered, opened.unsent, opened.basedOn],
    ['laptop', true, null, at(3)],
  );
});

test('the offered text survives editing and saving the other version, until it is saved itself', async (t) => {
  const browser = stubBrowser(t);
  browser.signIn(ANN);
  browser.respond = (_method, _path, body) => ({ status: 200, body: { ...record('', 4), ...body } });
  repo.saveLocalDocuments([unsentRecord('laptop', 2, at(1))]);
  open(record('phone', 3));

  const owner = createWorkOwner();
  writeLetterDraft(owner.scope(), typed('phone, edited', 4), 'doc-1', { pending: true, basedOn: at(3) });
  await createLetterRequests(owner).update('doc-1', typed('phone, edited', 4), { keepalive: false });
  writeLetterDraft(owner.scope(), typed('phone, edited', 4), 'doc-1', { pending: false, basedOn: at(4) });

  const again = open(record('phone, edited', 4));
  assert.equal(again.letter.content.greeting, 'phone, edited');
  assert.equal(again.unsent?.draft.content.greeting, 'laptop');
  forgetUnsentLetter(owner.scope(), 'doc-1', again.unsent!.id);
  assert.equal(open(record('phone, edited', 4)).unsent, null);
});

test('a draft saved on this device only does not come back over the phone\'s letter at the next open', (t) => {
  stubBrowser(t).signIn(ANN);
  repo.saveLocalDocuments([unsentRecord('laptop', 4, at(1))]);
  writeLetterDraft(scope(), typed('laptop', 4), 'doc-1', { pending: false, savedAt: at(4), basedOn: at(1) });
  open(record('phone', 3));
  const again = open(record('phone', 3));
  assert.deepEqual([again.letter.content.greeting, again.isRecovered], ['phone', false]);
  assert.equal(again.unsent?.draft.content.greeting, 'laptop');
});

test('a chosen text that is open but not saved yet is not offered again', (t) => {
  stubBrowser(t).signIn(ANN);
  repo.saveLocalDocuments([unsentRecord('laptop', 2, at(1))]);
  open(record('phone', 3));
  writeLetterDraft(scope(), typed('laptop', 4), 'doc-1', { pending: true, basedOn: at(3) });
  const opened = open(record('phone', 3));
  assert.deepEqual([opened.letter.content.greeting, opened.isRecovered, opened.unsent], ['laptop', true, null]);
});

test('two unsent texts are both kept, the later one is offered first', (t) => {
  stubBrowser(t).signIn(ANN);
  for (const [greeting, minute] of [['first', 2], ['second', 4]] as const) {
    repo.saveLocalDocuments([unsentRecord(greeting, minute, at(minute - 1))]);
    open(record('phone', minute + 1));
  }
  const { unsent } = open(record('phone', 5));
  assert.equal(unsent?.draft.content.greeting, 'second');
  forgetUnsentLetter(scope(), 'doc-1', unsent!.id);
  assert.equal(open(record('phone', 5)).unsent?.draft.content.greeting, 'first');
});

test('text the server turns out to have is neither offered nor kept as unsent', (t) => {
  stubBrowser(t).signIn(ANN);
  repo.saveLocalDocuments([unsentRecord('same', 2, at(1))]);
  writeLetterDraft(scope(), typed('same', 2), 'doc-1', { pending: true, basedOn: at(1) });
  assert.deepEqual([open(record('same', 3)).unsent, open(record('phone', 4)).unsent], [null, null]);
  assert.equal(repo.getLocalDocuments()[0].localEdit, undefined);
});

test('with a full storage the text is offered and both copies stay where they are', (t) => {
  const browser = stubBrowser(t);
  browser.signIn(ANN);
  repo.saveLocalDocuments([unsentRecord('laptop', 2, at(1))]);
  t.mock.method(window.localStorage, 'setItem', () => {
    throw new Error('full');
  });
  assert.equal(open(record('phone', 3)).unsent?.draft.content.greeting, 'laptop');
  assert.ok(repo.getLocalDocuments()[0].localEdit);
});

test('without the server this device\'s text opens and remembers the version it came from', (t) => {
  stubBrowser(t).signIn(ANN);
  writeLetterDraft(scope(), typed('laptop', 2), 'doc-1', { pending: true, basedOn: at(1) });
  const opened = open(unsentRecord('laptop', 2, at(1)));
  assert.deepEqual([opened.letter.content.greeting, opened.basedOn, opened.unsent], ['laptop', at(1), null]);
});

test('an offered text follows the letter to the id an import gives it', (t) => {
  stubBrowser(t).signIn(ANN);
  repo.saveLocalDocuments([unsentRecord('laptop', 2, at(1))]);
  open(record('phone', 3));
  moveDocumentScopedData('doc-1', 'doc-2');
  const moved = openStoredLetter(scope(), record('phone', 3, { id: 'doc-2' }), 'doc-2', null);
  assert.equal(moved.unsent?.draft.content.greeting, 'laptop');
});

test('a save that stays on this device is based on the version the editor opened', async (t) => {
  const browser = stubBrowser(t);
  browser.signIn(ANN);
  browser.respond = () => {
    throw new TypeError('offline');
  };
  // Another tab has refreshed the list; this editor still shows the letter from minute 1.
  repo.saveLocalDocuments([record('phone', 3)]);
  const saved = await createLetterRequests(createWorkOwner(), () => at(1)).update('doc-1', typed('laptop', 4), {
    keepalive: false,
  });
  assert.equal(repo.serverUpdatedAtOf(saved!), at(1));
});
