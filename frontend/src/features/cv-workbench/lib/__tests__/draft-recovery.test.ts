import assert from 'node:assert/strict';
import test from 'node:test';
import type { CvDetail } from '../../../../contracts/cv.contract.ts';
import { UNKNOWN_SERVER_VERSION } from '../../../../lib/workspace/local-edits.ts';
import { pickNewerDraft, pickNewestDraft, type DraftRecord } from '../draft-recovery.ts';
import { documentFingerprint } from '../document-sync.ts';

function cv(over: Partial<CvDetail> = {}, name = 'Server'): CvDetail {
  return {
    id: 'doc-1',
    title: 'CV',
    slug: 'cv',
    templateId: 't',
    status: 'draft',
    atsScore: 0,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-02T00:00:00.000Z',
    content: { personalInfo: { fullName: name } },
    ...over,
  } as unknown as CvDetail;
}

test('newer differing local draft wins and keeps server updatedAt', () => {
  const server = cv();
  const local: DraftRecord = { ...cv({}, 'Local'), draftSavedAt: '2026-01-03T00:00:00.000Z' };
  const out = pickNewerDraft(server, local);
  assert.equal(out.useLocal, true);
  assert.equal(out.cv.content.personalInfo.fullName, 'Local');
  assert.equal(out.cv.updatedAt, server.updatedAt);
});

test('older draft loses', () => {
  const local: DraftRecord = { ...cv({}, 'Local'), draftSavedAt: '2026-01-01T12:00:00.000Z' };
  assert.equal(pickNewerDraft(cv(), local).useLocal, false);
});

test('draft without timestamp loses', () => {
  assert.equal(pickNewerDraft(cv(), cv({}, 'Local')).useLocal, false);
});

test('draft of a different document loses', () => {
  const local: DraftRecord = { ...cv({ id: 'other' }, 'Local'), draftSavedAt: '2026-02-01T00:00:00.000Z' };
  assert.equal(pickNewerDraft(cv(), local).useLocal, false);
});

test('newer but identical draft is not treated as unsaved', () => {
  const local: DraftRecord = { ...cv(), draftSavedAt: '2026-02-01T00:00:00.000Z' };
  assert.equal(pickNewerDraft(cv(), local).useLocal, false);
});

test('null draft returns server copy', () => {
  const server = cv();
  assert.deepEqual(pickNewerDraft(server, null), {
    cv: server,
    useLocal: false,
    baseUpdatedAt: server.updatedAt,
  });
});

test('a draft wins over our own older request that reached the server after it was written', () => {
  const server = cv({ updatedAt: '2026-01-05T00:00:00.000Z' }, 'First edit');
  const local: DraftRecord = {
    ...cv({}, 'Second edit'),
    draftSavedAt: '2026-01-04T23:59:59.000Z',
    pendingWrites: [documentFingerprint(server)],
  };
  const out = pickNewerDraft(server, local);
  assert.equal(out.useLocal, true);
  assert.equal(out.cv.content.personalInfo.fullName, 'Second edit');
  // The same draft still loses to a change somebody else made later.
  assert.equal(pickNewerDraft({ ...server, title: 'Other' }, local).useLocal, false);
});

test('pickNewestDraft takes the latest usable draft', () => {
  const at = (d: string, name: string, id = 'doc-1'): DraftRecord => ({
    ...cv({ id }, name),
    draftSavedAt: `2026-01-0${d}T00:00:00.000Z`,
  });
  const out = pickNewestDraft(cv(), [at('3', 'A'), null, at('5', 'B'), at('9', 'Other CV', 'x')]);
  assert.equal(out.useLocal, true);
  assert.equal(out.cv.content.personalInfo.fullName, 'B');
  assert.equal(pickNewestDraft(cv(), [null]).useLocal, false);
});

test('a draft based on exactly this server version wins whatever the clocks say', () => {
  const server = cv({ updatedAt: '2026-01-05T00:00:00.000Z' });
  const local: DraftRecord = {
    ...cv({}, 'Edited'),
    draftSavedAt: '2026-01-01T00:00:00.000Z',
    serverUpdatedAt: '2026-01-05T00:00:00Z',
  };
  const out = pickNewerDraft(server, local);
  assert.equal(out.useLocal, true);
  assert.equal(out.baseUpdatedAt, server.updatedAt);
});

test('a newer draft based on an older server version keeps that base, so saving asks the user', () => {
  const server = cv({ updatedAt: '2026-01-05T00:00:00.000Z' }, 'Changed elsewhere');
  const base = '2026-01-02T00:00:00.000Z';
  const local: DraftRecord = {
    ...cv({}, 'Edited offline'),
    draftSavedAt: '2026-01-06T00:00:00.000Z',
    serverUpdatedAt: base,
  };
  assert.equal(pickNewestDraft(server, [local]).baseUpdatedAt, base);
  // Drafts from before this field, and server copies, use the server's own timestamp.
  assert.equal(pickNewerDraft(server, { ...local, serverUpdatedAt: undefined }).baseUpdatedAt, server.updatedAt);
  assert.equal(pickNewerDraft(server, null).baseUpdatedAt, server.updatedAt);
});

test('key order from the database does not make an identical draft look edited', () => {
  const server = cv({ content: { personalInfo: { fullName: 'A', email: 'e' } } as never });
  const local: DraftRecord = {
    ...cv({ content: { personalInfo: { email: 'e', fullName: 'A' } } as never }),
    draftSavedAt: '2026-02-01T00:00:00.000Z',
  };
  assert.equal(pickNewerDraft(server, local).useLocal, false);
});

test('an unsent draft older than the server copy is opened on its own base, so the user is asked', () => {
  // A rename on the dashboard, somebody else's save, or a device clock that is behind.
  const server = cv({ updatedAt: '2026-01-05T00:00:00.000Z' }, 'Later on server');
  const base = '2026-01-02T00:00:00.000Z';
  const local: DraftRecord = {
    ...cv({}, 'Edited offline'),
    draftSavedAt: '2026-01-04T00:00:00.000Z',
    serverUpdatedAt: base,
    unsent: true,
  };
  const out = pickNewerDraft(server, local);
  assert.equal(out.useLocal, true);
  assert.equal(out.cv.content.personalInfo.fullName, 'Edited offline');
  assert.equal(out.baseUpdatedAt, base);
  assert.equal(pickNewerDraft(server, { ...local, draftSavedAt: undefined }).useLocal, true);
});

test('an unsent draft of unknown origin never passes as based on the server copy', () => {
  const local: DraftRecord = { ...cv({}, 'Mine'), serverUpdatedAt: null, unsent: true };
  const out = pickNewerDraft(cv(), local);
  assert.equal(out.useLocal, true);
  assert.equal(out.baseUpdatedAt, UNKNOWN_SERVER_VERSION);
});

test('a draft the server has taken never hides what came later, whatever the clocks say', () => {
  const local: DraftRecord = {
    ...cv({}, 'Saved by us'),
    draftSavedAt: '2026-06-01T00:00:00.000Z',
    serverUpdatedAt: '2026-01-01T00:00:00.000Z',
    unsent: false,
  };
  assert.equal(pickNewerDraft(cv(), local).useLocal, false);
});
