import assert from 'node:assert/strict';
import test from 'node:test';

import type { CvDetail, Skill } from '../../../../contracts/cv.contract.ts';
import { BLANK_CV } from '../cv-history-reducer.ts';
import { findSkillGroup, patchSkillGroup } from '../skill-group.ts';

const group = (name: string, id?: string): Skill => ({ id, name, category: '', keywords: ['a', 'b', 'a'], hidden: false });
const cvWith = (...skills: Skill[]): CvDetail => ({ ...BLANK_CV, content: { ...BLANK_CV.content, skills } });
const names = (cv: CvDetail) => cv.content.skills.map((item) => item.name);

test('changes the group with that id', () => {
  const cv = cvWith(group('A', 'one'), group('B', 'two'));
  assert.deepEqual(names(patchSkillGroup(cv, 'two', () => ({ name: 'New' }))), ['A', 'New']);
});

test('groups without an id go by place, so typing the name of another one changes only this one', () => {
  const same = cvWith(group('Data'), group('Data'));
  assert.deepEqual(names(patchSkillGroup(same, 'skill-1', () => ({ name: 'Data S' }))), ['Data', 'Data S']);
  const cleared = cvWith(group(''), group(''));
  assert.deepEqual(names(patchSkillGroup(cleared, 'skill-0', () => ({ name: 'X' }))), ['X', '']);
});

test('a change is worked out from the group as it is now', () => {
  const cv = cvWith(group('A', 'one'));
  const next = patchSkillGroup(cv, 'one', ({ keywords }) => ({ keywords: keywords.filter((_, index) => index !== 2) }));
  assert.deepEqual(next.content.skills[0].keywords, ['a', 'b']);
});

test('a group that is gone changes nothing', () => {
  const cv = cvWith(group('A', 'one'));
  assert.equal(patchSkillGroup(cv, 'gone', () => ({ name: 'X' })), cv);
  assert.equal(findSkillGroup(cv, 'gone'), undefined);
  assert.equal(findSkillGroup(cv, 'one')?.name, 'A');
});
