import assert from 'node:assert/strict';
import test from 'node:test';

import type { CvContent, ExperienceEntry, VolunteerEntry } from '../../../../contracts/cv.contract.ts';
import { contentForAi, entryForAi } from '../ai-content.ts';
import { applyContentPatchToCv } from '../ai-proposal-applier.ts';
import { BLANK_CV } from '../cv-history-reducer.ts';

const job = (id: string, over: Partial<ExperienceEntry> = {}): ExperienceEntry => ({
  id, company: 'C', position: 'P', startDate: '2020', endDate: '2022', isCurrentRole: false, highlights: [], hidden: false, ...over,
});
const role: VolunteerEntry = { id: 'v', organization: 'O', position: 'P', startDate: '2019', endDate: '2021', isCurrentRole: true, highlights: [], hidden: false };
const content = (experience: ExperienceEntry[], volunteer: VolunteerEntry[] = []): CvContent => ({ ...BLANK_CV.content, experience, volunteer });

test('the AI does not see the end date of what is still going on', () => {
  const cv = content([job('now', { isCurrentRole: true }), job('past')], [role]);
  const sent = contentForAi(cv);
  assert.deepEqual(sent.experience.map(({ endDate }) => endDate), [null, '2022']);
  assert.equal(sent.volunteer?.[0].endDate, null);
  assert.equal(cv.experience[0].endDate, '2022', 'the CV itself keeps it');
  assert.equal(entryForAi(cv.experience[0]).endDate, null);
  assert.equal(entryForAi(cv.experience[1]), cv.experience[1]);
});

test('what the AI sends back does not erase an end date it never saw', () => {
  const cv = { ...BLANK_CV, content: content([job('now', { isCurrentRole: true }), job('past')], [role]) };
  const back = contentForAi(cv.content);
  const { experience, volunteer } = applyContentPatchToCv(cv, {
    experience: back.experience.map((entry) => ({ ...entry, position: 'New' })),
    volunteer: back.volunteer,
  }).content;
  assert.deepEqual(experience.map((e) => [e.position, e.endDate]), [['New', '2022'], ['New', '2022']]);
  assert.equal(volunteer?.[0].endDate, '2021');
});

test('an end date the AI gives, or removes where it saw it, is its change', () => {
  const cv = { ...BLANK_CV, content: content([job('now', { isCurrentRole: true }), job('past')]) };
  const { experience } = applyContentPatchToCv(cv, {
    experience: [job('now', { endDate: '2024' }), job('past', { endDate: null, isCurrentRole: true })],
  }).content;
  assert.deepEqual(experience.map((e) => e.endDate), ['2024', null]);
});
