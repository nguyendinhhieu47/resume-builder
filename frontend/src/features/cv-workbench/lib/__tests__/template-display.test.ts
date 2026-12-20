import assert from 'node:assert/strict';
import test from 'node:test';

import { resolveTemplateDisplay } from '../template-display.ts';
import { getTemplateById } from '../templates.ts';

const fakeT = (key: string) => `T(${key})`;

test('resolveTemplateDisplay localises photo templates through common.photoTemplates', () => {
  const d = resolveTemplateDisplay(getTemplateById('photo-teal'), fakeT);
  assert.equal(d.name, 'T(photoTemplates.photo-teal.name)');
  assert.equal(d.subtitle, 'T(photoTemplates.photo-teal.subtitle)');
  assert.equal(d.description, 'T(photoTemplates.photo-teal.description)');
  assert.equal(d.bestFor, 'T(photoTemplates.photo-teal.bestFor)');
  assert.deepEqual(d.features.slice(0, 2), ['T(photoTemplates.features.fullSidebar)', 'T(photoTemplates.features.photo)']);
});

test('resolveTemplateDisplay keeps catalog text for the other templates', () => {
  const tpl = getTemplateById('harvard-ats-clean');
  const d = resolveTemplateDisplay(tpl, fakeT);
  assert.equal(d.name, tpl.name);
  assert.deepEqual(d.features, tpl.features);
});
