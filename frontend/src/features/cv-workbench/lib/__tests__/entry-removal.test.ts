import assert from 'node:assert/strict';
import test from 'node:test';

import type { CvDetail } from '../../../../contracts/cv.contract.ts';
import { patchSectionItemById, removeSectionItemById } from '../cv-collection-mutators.ts';
import { moveSectionItemInCv } from '../cv-reorder.ts';
import { BLANK_CV, createInitialHistoryState, cvHistoryReducer, type CvHistoryState } from '../cv-history-reducer.ts';
import { isEntryBack, putEntryBack, takeEntry } from '../entry-removal.ts';

const award = (id: string, title = id) => ({ id, title, awarder: '', date: '', hidden: false });

function cvWith(awards: string[], skills: CvDetail['content']['skills'] = []): CvDetail {
  return { ...BLANK_CV, content: { ...BLANK_CV.content, awards: awards.map((id) => award(id)), skills } };
}
const ids = (cv: CvDetail) => (cv.content.awards ?? []).map((item) => item.id).join('');

/** Deletes an award the way the editor does, and gives the press of the message's undo. */
function remove(state: CvHistoryState, id: string) {
  const before = state.current;
  const removed = takeEntry(before, 'awards', id);
  assert.ok(removed);
  const after = cvHistoryReducer(state, (prev) => removeSectionItemById(prev, 'awards', id));
  const undo = (now: CvHistoryState) =>
    cvHistoryReducer(now, { __op: 'undoStep', before, otherwise: (prev) => putEntryBack(prev, removed) });
  return { after, undo };
}

test('undo right after a delete is the plain undo: no new step, and redo deletes again', () => {
  const start = createInitialHistoryState(cvWith(['A', 'B', 'C']));
  const { after, undo } = remove(start, 'B');
  const undone = undo(after);
  assert.equal(undone.current, start.current);
  assert.equal(undone.past.length, 0);
  assert.equal(ids(cvHistoryReducer(undone, { __op: 'redo' }).current), 'AC');
});

test('undo after further typing brings the entry back and keeps the typing', () => {
  const { after, undo } = remove(createInitialHistoryState(cvWith(['A', 'B', 'C'])), 'B');
  const typed = cvHistoryReducer(after, (prev) => patchSectionItemById(prev, 'awards', 'C', { title: 'Typed' }));
  const undone = undo(typed);
  assert.equal(ids(undone.current), 'ABC');
  assert.equal(undone.current.content.awards?.[2].title, 'Typed');
  assert.equal(cvHistoryReducer(undone, { __op: 'undo' }).current, typed.current);
});

test('typing that the history folds into one step is kept too', () => {
  const { after, undo } = remove(createInitialHistoryState(cvWith(['A', 'B'])), 'B');
  const typed = cvHistoryReducer(after, {
    __op: 'coalesce',
    key: 'a',
    now: 1,
    updater: (prev) => patchSectionItemById(prev, 'awards', 'A', { title: 'Typed' }),
  });
  const undone = undo(typed);
  assert.equal(ids(undone.current), 'AB');
  assert.equal(undone.current.content.awards?.[0].title, 'Typed');
});

test('an entry already back is not added twice', () => {
  const { after, undo } = remove(createInitialHistoryState(cvWith(['A', 'B'])), 'B');
  const back = cvHistoryReducer(after, { __op: 'undo' });
  assert.equal(undo(back), back);
});

test('once the toolbar undo brought the entry back, the message leaves later typing alone', () => {
  const { after, undo } = remove(createInitialHistoryState(cvWith(['A', 'B', 'C'])), 'B');
  const back = cvHistoryReducer(after, { __op: 'undo' });
  const typed = cvHistoryReducer(back, (prev) => patchSectionItemById(prev, 'awards', 'C', { title: 'Typed' }));
  assert.equal(undo(typed), typed);
});

test('once the toolbar undo brought the entry back, the message leaves a later reorder alone', () => {
  const { after, undo } = remove(createInitialHistoryState(cvWith(['A', 'B', 'C'])), 'B');
  const back = cvHistoryReducer(after, { __op: 'undo' });
  const moved = cvHistoryReducer(back, (prev) => moveSectionItemInCv(prev, 'awards', 'C', 'up'));
  assert.equal(ids(moved.current), 'ACB');
  assert.equal(undo(moved), moved);
});

test('one of two equal skill groups without an id can be deleted and brought back', () => {
  const group = { name: 'X', category: 'General', keywords: [], hidden: false };
  const cv = cvWith([], [{ ...group }, { ...group }]);
  const removed = takeEntry(cv, 'skills', 'skill-1');
  assert.ok(removed);
  assert.equal(isEntryBack(cv, removed), true);
  const without = cvWith([], [{ ...group }]);
  assert.equal(isEntryBack(without, removed), false);
  assert.equal(putEntryBack(without, removed).content.skills.length, 2);
});

test('undo works after a delete that was undone and redone', () => {
  const { after, undo } = remove(createInitialHistoryState(cvWith(['A', 'B'])), 'B');
  const redone = cvHistoryReducer(cvHistoryReducer(after, { __op: 'undo' }), { __op: 'redo' });
  assert.equal(ids(undo(redone).current), 'AB');
});

test('the entry returns beside its old neighbours, whatever happened to the list', () => {
  const removed = takeEntry(cvWith(['A', 'B', 'C', 'D']), 'awards', 'B');
  assert.ok(removed);
  assert.equal(ids(putEntryBack(cvWith(['N', 'A', 'C', 'D']), removed)), 'NABCD');
  assert.equal(ids(putEntryBack(cvWith(['A', 'D']), removed)), 'ABD');
  assert.equal(ids(putEntryBack(cvWith(['A', 'N']), removed)), 'ABN');
  assert.equal(ids(putEntryBack(cvWith(['N']), removed)), 'NB');
  assert.equal(ids(putEntryBack(cvWith([]), removed)), 'B');
});

test('skill groups without an id are found by position and put back once', () => {
  const group = (name: string) => ({ name, category: 'General', keywords: [], hidden: false });
  const cv = cvWith([], [group('X'), group('Y'), group('Z')]);
  const removed = takeEntry(cv, 'skills', 'skill-1');
  assert.ok(removed);
  const names = (value: CvDetail) => value.content.skills.map((item) => item.name).join('');
  // A copy, as after a reload from the server: none of the objects are the same.
  const synced = structuredClone(cvWith([], [group('X'), group('Z')]));
  assert.equal(names(putEntryBack(synced, removed)), 'XYZ');
  assert.equal(names(putEntryBack(structuredClone(cv), removed)), 'XYZ');
});

test('an unknown entry cannot be taken', () => {
  assert.equal(takeEntry(cvWith(['A']), 'awards', 'Z'), null);
});
