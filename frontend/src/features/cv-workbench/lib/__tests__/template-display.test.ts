import assert from 'node:assert/strict';
import test from 'node:test';

import { resolveTemplateDisplay, templateNameOf } from '../template-display.ts';
import { ALL_TEMPLATE_SPEC_IDS } from '../../../../lib/pdf-engine/template-specs.ts';
import { RESUME_TEMPLATES, getTemplateById } from '../templates.ts';

const fakeT = (key: string) => `T(${key})`;

test('resolveTemplateDisplay localises photo templates through common.photoTemplates', () => {
  const d = resolveTemplateDisplay(getTemplateById('photo-sage'), fakeT);
  assert.equal(d.name, 'T(photoTemplates.photo-sage.name)');
  assert.equal(d.bestFor, 'T(photoTemplates.photo-sage.bestFor)');
  assert.deepEqual(d.features?.slice(0, 2), ['T(photoTemplates.features.fullSidebar)', 'T(photoTemplates.features.photo)']);
});

test('resolveTemplateDisplay keeps catalog text for the other templates', () => {
  const tpl = getTemplateById('harvard-ats-clean');
  const d = resolveTemplateDisplay(tpl, fakeT);
  assert.equal(d.name, tpl.name);
  assert.equal(d.bestFor, tpl.bestFor);
});

test('a CV with a template that is no longer offered still says its name', () => {
  assert.equal(templateNameOf('swiss-grid', fakeT), 'Swiss Grid 01');
  assert.equal(templateNameOf('photo-teal', fakeT), 'T(photoTemplates.photo-teal.name)');
  assert.equal(templateNameOf('harvard-ats-clean', fakeT), 'Harvard ATS Standard');
  assert.equal(templateNameOf('gone', fakeT), 'gone');
  const retired = ALL_TEMPLATE_SPEC_IDS.filter((id) => !RESUME_TEMPLATES.some((tpl) => tpl.id === id));
  assert.equal(retired.length, 18);
  for (const id of retired) assert.notEqual(templateNameOf(id, fakeT), id);
});
