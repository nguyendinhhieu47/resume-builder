import assert from 'node:assert/strict';
import test from 'node:test';
import type { CvDetail } from '../../../../contracts/cv.contract.ts';
import { pickNewerDraft, type DraftRecord } from '../draft-recovery.ts';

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
  assert.deepEqual(pickNewerDraft(server, null), { cv: server, useLocal: false });
});
