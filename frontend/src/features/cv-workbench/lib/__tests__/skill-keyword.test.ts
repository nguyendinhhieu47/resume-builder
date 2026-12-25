import assert from 'node:assert/strict';
import test from 'node:test';

import type { CvDetail, Skill } from '@/contracts/cv.contract';

import { BLANK_CV, createInitialHistoryState, cvHistoryReducer } from '../cv-history-reducer.ts';
import { addKeyword, hasAddedKeyword, keywordGroup, removeAddedKeyword } from '../skill-keyword.ts';

const group = (patch: Partial<Skill>): Skill => ({ name: 'Tools', category: 'General', keywords: [], hidden: false, ...patch });
const cvWith = (...skills: Skill[]): CvDetail => ({ ...BLANK_CV, content: { ...BLANK_CV.content, skills } });
const newGroup = { id: 'new', name: 'Skills' };
const words = (cv: CvDetail) => cv.content.skills.map((s) => s.keywords);

test('the keyword goes to the first group the CV shows, and only there', () => {
  const cv = cvWith(group({ id: 'h', hidden: true }), group({ id: 'a', keywords: ['Go'] }), group({ id: 'b' }));
  assert.equal(keywordGroup(cv)?.id, 'a');
  const step = addKeyword(cv, 'Kafka', newGroup);
  assert.deepEqual(step && words(step.cv), [[], ['Go', 'Kafka'], []]);
});

test('without a group the CV shows, one is made', () => {
  const step = addKeyword(cvWith(), 'Kafka', newGroup);
  assert.deepEqual(step?.cv.content.skills, [group({ id: 'new', name: 'Skills', keywords: ['Kafka'] })]);
});

test('a second press adds nothing', () => {
  const step = addKeyword(cvWith(group({ id: 'a' })), 'Kafka', newGroup);
  assert.ok(step);
  assert.equal(addKeyword(step.cv, 'kafka', newGroup), null);
});

test('undo right away is the plain undo and brings back the very same CV', () => {
  const cv = cvWith(group({ id: 'a', keywords: ['Go'] }));
  const step = addKeyword(cv, 'Kafka', newGroup);
  assert.ok(step);
  let state = cvHistoryReducer(createInitialHistoryState(cv), () => step.cv);
  state = cvHistoryReducer(state, { __op: 'undoStep', before: cv, otherwise: (prev) => removeAddedKeyword(prev, step.added) });
  assert.equal(state.current, cv);
  assert.equal(state.past.length, 0);
  assert.equal(state.future.length, 1);
});

test('undo after more typing removes the keyword and keeps the typing', () => {
  const cv = cvWith(group({ id: 'a', keywords: ['Go'] }));
  const step = addKeyword(cv, 'Kafka', newGroup);
  assert.ok(step);
  let state = cvHistoryReducer(createInitialHistoryState(cv), () => step.cv);
  state = cvHistoryReducer(state, (prev) => ({ ...prev, title: 'Typed' }));
  state = cvHistoryReducer(state, (prev) => ({
    ...prev,
    content: { ...prev.content, skills: prev.content.skills.map((s) => ({ ...s, name: 'Renamed' })) },
  }));
  state = cvHistoryReducer(state, { __op: 'undoStep', before: cv, otherwise: (prev) => removeAddedKeyword(prev, step.added) });
  assert.equal(state.current.title, 'Typed');
  assert.equal(state.current.content.skills[0].name, 'Renamed');
  assert.deepEqual(words(state.current), [['Go']]);
});

test('a made group goes away with its keyword, unless something else is in it', () => {
  const step = addKeyword(cvWith(), 'Kafka', newGroup);
  assert.ok(step);
  assert.deepEqual(removeAddedKeyword(step.cv, step.added).content.skills, []);
  const more = cvWith({ ...step.cv.content.skills[0], keywords: ['Kafka', 'Mine'] });
  assert.deepEqual(words(removeAddedKeyword(more, step.added)), [['Mine']]);
});

test('groups without an id: found by place and name, and equal names do not both change', () => {
  const cv = cvWith(group({ keywords: ['Go'] }), group({ keywords: ['Figma'] }));
  const step = addKeyword(cv, 'Kafka', newGroup);
  assert.ok(step);
  assert.deepEqual(words(step.cv), [['Go', 'Kafka'], ['Figma']]);
  const swapped = cvWith(step.cv.content.skills[1], step.cv.content.skills[0]);
  assert.deepEqual(words(removeAddedKeyword(swapped, step.added)), [['Figma'], ['Go']]);
});

test('once the keyword is gone there is nothing to undo', () => {
  const cv = cvWith(group({ id: 'a' }));
  const step = addKeyword(cv, 'Kafka', newGroup);
  assert.ok(step);
  assert.equal(hasAddedKeyword(step.cv, step.added), true);
  assert.equal(hasAddedKeyword(cv, step.added), false);
  assert.equal(removeAddedKeyword(cv, step.added), cv);
});

test('a CV without a list of skills gets one, and loses the group again on undo', () => {
  const cv = { ...BLANK_CV, content: { ...BLANK_CV.content, skills: undefined as unknown as Skill[] } };
  assert.equal(keywordGroup(cv), undefined);
  const step = addKeyword(cv, 'Kafka', newGroup);
  assert.ok(step);
  assert.deepEqual(words(step.cv), [['Kafka']]);
  assert.deepEqual(words(removeAddedKeyword(step.cv, step.added)), []);
});
