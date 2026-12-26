import assert from 'node:assert/strict';
import test from 'node:test';

import { readDesignConfig } from '../read-design-config.ts';

test('keeps what is valid and adds nothing', () => {
  const design = { fontSize: 9.5, primaryColor: '#112233', sectionOrder: ['skills'], sectionTitles: { skills: 'Tools' } };
  assert.deepEqual(readDesignConfig(design), design);
  assert.deepEqual(readDesignConfig({}), {});
});

test('leaves out only what cannot be drawn', () => {
  const read = readDesignConfig({
    fontSize: 'abc',
    fontFamily: 'zzz',
    marginMm: 12,
    unknown: true,
    sectionOrder: ['skills', 'nonsense', 3, 'summary'],
    sectionTitles: { skills: { a: 1 }, summary: 'About' },
  });
  assert.deepEqual(read, { marginMm: 12, sectionOrder: ['skills', 'summary'], sectionTitles: { summary: 'About' } });
});

test('anything but an object is no design', () => {
  for (const raw of [null, undefined, [], 'x', 3]) assert.equal(readDesignConfig(raw), undefined);
});
