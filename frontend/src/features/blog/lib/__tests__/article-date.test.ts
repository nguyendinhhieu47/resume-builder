import assert from 'node:assert/strict';
import test from 'node:test';

import { formatArticleDate } from '../article-date.ts';

test('formatArticleDate renders the calendar date in the reader locale, never shifted by time zone', () => {
  assert.equal(formatArticleDate('2026-12-05', 'en'), 'Dec 5, 2026');
  assert.match(formatArticleDate('2026-12-05', 'vi'), /5.*12.*2026/);
  assert.match(formatArticleDate('2026-12-31', 'ja'), /2026.*12.*31/);
});
