import assert from 'node:assert/strict';
import test from 'node:test';

import type { CvContent } from '../../../contracts/cv.contract.ts';
import { ALL_TEMPLATE_SPEC_IDS, TEMPLATE_SPECS } from '../../pdf-engine/template-specs.ts';
import { getIndustryPreset, INDUSTRY_PRESET_IDS } from '../../resume-presets.ts';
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

test('every template gives its own text size and margin, so a new CV looks like its picture', () => {
  for (const mode of ['blank', 'sample'] as const) {
    for (const id of ALL_TEMPLATE_SPEC_IDS) {
      const { designConfig } = resumeDraftFromChoice({ mode, industry: 'business', docLang: 'auto', templateId: id }, ctx);
      const spec = TEMPLATE_SPECS[id];
      assert.deepEqual(
        [designConfig.fontSize, designConfig.marginMm],
        [spec.defaultBaseFontSize, spec.defaultMarginMm],
        `${mode} ${id}`,
      );
    }
  }
});

test("without a chosen template the size and margin are those of the industry's template", () => {
  for (const industry of INDUSTRY_PRESET_IDS) {
    const { templateId, designConfig } = resumeDraftFromChoice({ mode: 'sample', industry, docLang: 'auto' }, ctx);
    const spec = TEMPLATE_SPECS[templateId];
    assert.deepEqual([designConfig.fontSize, designConfig.marginMm], [spec.defaultBaseFontSize, spec.defaultMarginMm]);
  }
});
