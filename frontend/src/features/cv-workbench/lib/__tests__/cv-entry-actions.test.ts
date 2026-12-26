import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { CvDetail } from '@/contracts/cv.contract';
import { cvEntryActions } from '../cv-entry-actions.ts';

function open(content: object) {
  let cv = { content: { skills: [], ...content } } as unknown as CvDetail;
  return { actions: cvEntryActions((updater) => (cv = updater(cv))), read: () => cv.content };
}

test('jobs are added at the top and languages at the end', () => {
  const { actions, read } = open({ experience: [{ id: 'old' }], languages: [{ id: 'old' }] });
  actions.addExperience();
  actions.addLanguage();
  assert.deepEqual(read().experience.map(({ id }) => id === 'old'), [false, true]);
  assert.deepEqual(read().languages?.map(({ id }) => id === 'old'), [true, false]);
});

test('a section that an old CV does not have is started', () => {
  const { actions, read } = open({});
  actions.addProfile();
  actions.addVolunteer();
  assert.equal(read().profiles?.[0].network, 'LinkedIn');
  assert.deepEqual(read().volunteer?.[0].highlights, ['']);
});

test('one entry is changed, hidden and removed', () => {
  const { actions, read } = open({ awards: [{ id: 'a', title: '' }, { id: 'b', title: 'B' }] });
  actions.updateAward('a', { title: 'A' });
  actions.toggleAwardVisibility('a');
  assert.deepEqual(read().awards?.[0], { id: 'a', title: 'A', hidden: true });
  actions.removeAward('b');
  assert.equal(read().awards?.length, 1);
});

test('a skill group without an id is found by its name or its place', () => {
  const { actions, read } = open({ skills: [{ name: 'Go' }, { name: 'SQL' }, { id: 'x', name: 'CSS' }] });
  actions.toggleSkillVisibility('skill-1');
  assert.deepEqual(read().skills.map(({ hidden }) => Boolean(hidden)), [false, true, false]);
  actions.removeSkill('Go');
  actions.removeSkill('x');
  assert.deepEqual(read().skills.map(({ name }) => name), ['SQL']);
});
