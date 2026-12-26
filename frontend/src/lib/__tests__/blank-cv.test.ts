import assert from 'node:assert/strict';
import test from 'node:test';

import { CvContentSchema } from '../../contracts/cv.contract.ts';
import { SUPPORTED_LOCALES } from '../../i18n/locales.ts';
import { getIndustryPreset } from '../resume-presets.ts';
import { createBlankCv } from '../starter-cv.ts';

test('createBlankCv returns a CV with no sample content', () => {
  const blank = createBlankCv('vi');
  const { personalInfo, ...sections } = blank.content;

  for (const [field, value] of Object.entries(personalInfo)) {
    assert.equal(value, '', `personalInfo.${field} should be empty`);
  }
  for (const [section, entries] of Object.entries(sections)) {
    assert.deepEqual(entries, [], `${section} should have no entries`);
  }
});

test('createBlankCv content passes the CV content schema', () => {
  const parsed = CvContentSchema.safeParse(createBlankCv('en').content);
  assert.ok(parsed.success, parsed.success ? '' : parsed.error.message);
});

test('createBlankCv keeps the general section order and the chosen document language', () => {
  for (const locale of SUPPORTED_LOCALES) {
    const blank = createBlankCv(locale);
    assert.equal(blank.designConfig.documentLanguage, locale);
    assert.equal(blank.designConfig.industry, 'general');
    assert.deepEqual(blank.designConfig.sectionOrder, getIndustryPreset('general').sectionOrder);
    assert.equal(blank.templateId, getIndustryPreset('general').defaultTemplateId);
  }
});

test('createBlankCv omits documentLanguage when none is given', () => {
  assert.equal('documentLanguage' in createBlankCv().designConfig, false);
});
