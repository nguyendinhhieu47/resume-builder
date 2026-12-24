import assert from 'node:assert/strict';
import test from 'node:test';

import { countByStyle } from '../template-counts.ts';
import { TEMPLATE_STYLE_FILTERS } from '../template-filter.ts';
import { RESUME_TEMPLATES } from '../templates.ts';

test('counts every style of the catalog; "all" is the whole list and photo comes last', () => {
  const counts = countByStyle(RESUME_TEMPLATES);
  assert.deepEqual(Object.keys(counts), [...TEMPLATE_STYLE_FILTERS]);
  assert.equal(Object.keys(counts).at(-1), 'photo');
  assert.equal(counts.all, RESUME_TEMPLATES.length);
  assert.equal(counts.photo, RESUME_TEMPLATES.filter((tpl) => tpl.category === 'photo').length);
  const { all, ...styles } = counts;
  assert.equal(Object.values(styles).reduce((sum, count) => sum + count, 0), all);
});

test('a style without templates counts zero', () => {
  const onlyPhoto = RESUME_TEMPLATES.filter((tpl) => tpl.category === 'photo');
  assert.equal(countByStyle(onlyPhoto).modern, 0);
  assert.equal(countByStyle([]).all, 0);
});
