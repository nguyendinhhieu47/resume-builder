import assert from 'node:assert/strict';
import test from 'node:test';

import { ApiError } from '../../../../lib/api-client.ts';
import type { StoredDocumentRecord } from '../../../../lib/workspace/types.ts';
import { afterLoad, openableKind, screenAfterLoad, type PublicViewerState } from '../viewer-state.ts';

const resume = {
  slug: 'a',
  ownerUsername: 'lan',
  title: 'CV',
  docType: 'resume',
  isPublic: true,
  hasSharePassword: false,
  content: { personalInfo: {} },
} as unknown as StoredDocumentRecord;
const letter = {
  ...resume,
  docType: 'cover_letter',
  content: { sender: {}, recipient: {}, paragraphs: [] },
} as unknown as StoredDocumentRecord;

const request = { username: 'lan', slug: 'a', localDocs: [] as StoredDocumentRecord[], withPassword: false };
const loading: PublicViewerState = { status: 'loading' };
const locked: PublicViewerState = { status: 'locked', title: 'CV', attempt: 0 };
const fail = (status: number, details?: unknown) => ({ error: new ApiError(status, 'X', 'x', details) });
const offline = { error: new TypeError('Failed to fetch') };

test('a document opens as what it is, never as something else', () => {
  assert.equal(openableKind(resume), 'resume');
  assert.equal(openableKind(letter), 'letter');
  for (const content of [undefined, null, {}]) {
    assert.equal(openableKind({ ...resume, content } as never), null);
    assert.equal(openableKind({ ...letter, content } as never), null);
  }
  assert.equal(openableKind({ ...resume, content: letter.content }), null);
});

test('a loaded document is ready; one without content cannot be opened', () => {
  const shown = afterLoad(loading, { doc: letter }, request);
  assert.ok(shown.status === 'ready');
  assert.deepEqual([shown.kind, shown.doc.id, shown.focusTitle], ['letter', letter.id, false]);
  const empty = { ...resume, content: {} } as never;
  assert.deepEqual(afterLoad(loading, { doc: empty }, request), { status: 'unreadable' });
});

test('a document that was stored in parts is shown with the rest empty', () => {
  const person = { ...resume, content: { personalInfo: { fullName: 'Lan', email: 'lan@' } } } as never;
  const shown = afterLoad(loading, { doc: person }, request);
  assert.ok(shown.status === 'ready');
  const content = shown.doc.content as unknown as { experience: unknown[]; personalInfo: object };
  assert.deepEqual([content.experience, content.personalInfo], [[], { fullName: 'Lan', title: '', email: 'lan@' }]);
});

test('after a screen with a control the title takes focus', () => {
  const next = afterLoad(locked, { doc: resume }, request);
  assert.equal(next.status === 'ready' && next.focusTitle, true);
});

test('the gate opens on a 403 and counts refused attempts', () => {
  const first = afterLoad(loading, fail(403, { title: 'Backend' }), request);
  assert.deepEqual(first, { status: 'locked', title: 'Backend', attempt: 0 });
  const again = afterLoad(first, fail(403), { ...request, withPassword: true });
  assert.deepEqual(again, { status: 'locked', title: 'Backend', error: 'incorrectPassword', attempt: 1 });
});

test('a failed retry counts too, so it is announced again', () => {
  const first = afterLoad(loading, offline, request);
  assert.deepEqual(first, { status: 'network', message: 'networkDesc', attempt: 0 });
  assert.deepEqual(afterLoad(first, fail(503), request), {
    status: 'network',
    message: 'busyDesc',
    attempt: 1,
  });
});

test('a 404 is not found, also from the gate', () => {
  assert.deepEqual(afterLoad(loading, fail(404), request), { status: 'not-found' });
  assert.deepEqual(afterLoad(locked, fail(404), { ...request, withPassword: true }), { status: 'not-found' });
});

test('the local copy stands in only when no password was given', () => {
  const local = { ...request, localDocs: [resume] };
  assert.equal(afterLoad(loading, offline, local).status, 'ready');
  assert.equal(afterLoad(loading, fail(404), local).status, 'ready');
  assert.equal(afterLoad(loading, fail(403), local).status, 'locked');
  assert.equal(afterLoad(locked, offline, { ...local, withPassword: true }).status, 'locked');
  assert.equal(afterLoad(loading, offline, { ...local, username: 'minh' }).status, 'network');
});

test('a moved link is followed before the local copy and before the password gate', () => {
  const moved = { error: new ApiError(404, 'USERNAME_CHANGED', 'x', { username: 'lan-moi' }) };
  const asked: unknown[] = [];
  const follow = (error: unknown) => asked.push(error) > 0;
  const local = { ...request, localDocs: [resume] };
  assert.equal(screenAfterLoad(loading, moved, local, follow), null);
  assert.equal(screenAfterLoad(locked, moved, { ...request, withPassword: true }, follow), null);
  assert.deepEqual(asked, [moved.error, moved.error]);
});

test('an answer that does not move shows its screen, and a document is never asked about', () => {
  assert.deepEqual(screenAfterLoad(loading, fail(404), request, () => false), { status: 'not-found' });
  const follow = () => assert.fail('nothing to follow');
  assert.equal(screenAfterLoad(loading, { doc: resume }, request, follow)?.status, 'ready');
});
