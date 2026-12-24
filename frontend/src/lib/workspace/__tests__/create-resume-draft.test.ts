import assert from 'node:assert/strict';
import test from 'node:test';

import type { CvContent } from '../../../contracts/cv.contract.ts';
import { getIndustryPreset } from '../../resume-presets.ts';
import { resumeDraftFromChoice } from '../create-resume-draft.ts';

const ctx = { uiLocale: 'vi', blankTitle: 'CV mới', resumeCount: 2 };

test('blank: empty fields, the given title and the next number', () => {
  const draft = resumeDraftFromChoice({ mode: 'blank', industry: 'tech', docLang: 'auto' }, ctx);
  assert.equal(draft.docType, 'resume');
  assert.equal(draft.title, 'CV mới (3)');
  assert.equal((draft.content as CvContent).personalInfo.fullName, '');
  assert.equal(draft.templateId, getIndustryPreset('general').defaultTemplateId);
});

test('sample: the content and template of the chosen industry', () => {
  const draft = resumeDraftFromChoice({ mode: 'sample', industry: 'business', docLang: 'en' }, ctx);
  assert.notEqual((draft.content as CvContent).personalInfo.fullName, '');
  assert.match(draft.title, / \(3\)$/);
  assert.equal(draft.templateId, getIndustryPreset('business').defaultTemplateId);
});

test('a chosen template wins over the one of the industry', () => {
  for (const mode of ['blank', 'sample'] as const) {
    const draft = resumeDraftFromChoice(
      { mode, industry: 'business', docLang: 'auto', templateId: 'swiss-grid' },
      ctx,
    );
    assert.equal(draft.templateId, 'swiss-grid');
  }
});

test('auto writes in the language of the page, another choice in its own', () => {
  const language = (docLang: 'auto' | 'ja') =>
    resumeDraftFromChoice({ mode: 'blank', industry: 'general', docLang }, ctx).designConfig?.documentLanguage;
  assert.equal(language('auto'), 'vi');
  assert.equal(language('ja'), 'ja');
});
