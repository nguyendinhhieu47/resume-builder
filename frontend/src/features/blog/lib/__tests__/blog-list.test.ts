import assert from 'node:assert/strict';
import test from 'node:test';

import { getArticles } from '../blog-data.ts';
import { countByCategory, filterArticles, foreignArticleLang, parseCategory, toSummaries } from '../blog-list.ts';

const summaries = toSummaries(getArticles('vi'));

test('summaries drop the article body and keep the order', () => {
  assert.deepEqual(summaries.map((a) => a.slug), getArticles('vi').map((a) => a.slug));
  assert.ok(summaries.every((a) => !('content' in a)));
});

test('counts cover every article, one entry per category plus the total', () => {
  assert.deepEqual(countByCategory(summaries), { all: 6, basics: 2, ats: 2, writing: 2 });
  assert.deepEqual(countByCategory([]), { all: 0, basics: 0, ats: 0, writing: 0 });
});

test('parseCategory accepts a known category and reads anything else as all', () => {
  assert.equal(parseCategory('ats'), 'ats');
  assert.equal(parseCategory(['writing', 'ats']), 'writing');
  assert.equal(parseCategory('nope'), 'all');
  assert.equal(parseCategory(undefined), 'all');
});

test('filterArticles narrows by category', () => {
  assert.equal(filterArticles(summaries, 'all', '').length, 6);
  const ats = filterArticles(summaries, 'ats', '');
  assert.equal(ats.length, 2);
  assert.ok(ats.every((a) => a.category === 'ats'));
});

test('filterArticles matches title and excerpt, ignoring case, spaces and Unicode form', () => {
  assert.equal(filterArticles(summaries, 'all', '  xyz ')[0]?.slug, 'xyz-bullet-points');
  // "Cấu trúc" typed with combining marks (NFD) must still find the precomposed title.
  assert.ok(filterArticles(summaries, 'all', 'CẤU TRÚC'.normalize('NFD')).length > 0);
  assert.equal(filterArticles(summaries, 'all', 'vài chục giây')[0]?.slug, 'resume-structure');
});

test('filterArticles applies category and search together, and can be empty', () => {
  assert.deepEqual(filterArticles(summaries, 'basics', 'xyz'), []);
  assert.deepEqual(filterArticles(summaries, 'all', 'zzzz'), []);
});

test('only a locale without its own articles marks the English text with its language', () => {
  assert.equal(foreignArticleLang('vi'), undefined);
  assert.equal(foreignArticleLang('en'), undefined);
  for (const locale of ['ja', 'ko', 'zh-CN', 'zh-TW']) assert.equal(foreignArticleLang(locale), 'en');
});
