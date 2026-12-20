import assert from 'node:assert/strict';
import test from 'node:test';

import { RESUME_TEMPLATES } from '../templates.ts';
import { filterTemplates, TEMPLATE_STYLE_FILTERS } from '../template-filter.ts';

const plain = (tpl: (typeof RESUME_TEMPLATES)[number]) => [tpl.name];
const base = { columns: 'all', industry: 'all', style: 'all', query: '' } as const;

test('style filter keeps only templates of that style', () => {
  const photo = filterTemplates(RESUME_TEMPLATES, { ...base, style: 'photo' }, plain);
  assert.equal(photo.length, 14);
  assert.ok(photo.every((t) => t.category === 'photo'));
  const ats = filterTemplates(RESUME_TEMPLATES, { ...base, style: 'ats-standard' }, plain);
  assert.ok(ats.length > 0 && ats.every((t) => t.category === 'ats-standard'));
});

test('filters combine and keep catalog order', () => {
  const out = filterTemplates(RESUME_TEMPLATES, { ...base, style: 'photo', columns: 1 }, plain);
  assert.deepEqual(out.map((t) => t.id), ['photo-single', 'photo-timeline']);
  assert.deepEqual(filterTemplates(RESUME_TEMPLATES, base, plain), RESUME_TEMPLATES);
});

test('search matches the localised text and ignores case', () => {
  const out = filterTemplates(RESUME_TEMPLATES, { ...base, query: 'XANH LÁ' }, (tpl) =>
    tpl.id === 'photo-sage' ? ['Xanh lá'] : [tpl.name]
  );
  assert.deepEqual(out.map((t) => t.id), ['photo-sage']);
});

test('style options list every catalog category, photo last', () => {
  const cats = new Set(RESUME_TEMPLATES.map((t) => t.category));
  assert.deepEqual(new Set(TEMPLATE_STYLE_FILTERS.filter((s) => s !== 'all')), cats);
  assert.equal(TEMPLATE_STYLE_FILTERS[0], 'all');
  assert.equal(TEMPLATE_STYLE_FILTERS.at(-1), 'photo');
});
