import assert from 'node:assert/strict';
import test from 'node:test';

import {
  ARTICLE_CATEGORIES,
  ARTICLE_SLUGS,
  formatArticleDate,
  getAdjacentArticles,
  getArticleBySlug,
  getArticles,
} from '../blog-data.ts';

const en = getArticles('en');
const vi = getArticles('vi');

test('every article exists in English and Vietnamese with the same slug, order and category', () => {
  assert.deepEqual(
    vi.map((a) => [a.slug, a.category]),
    en.map((a) => [a.slug, a.category])
  );
  assert.deepEqual(ARTICLE_SLUGS, en.map((a) => a.slug));
});

test('slugs are unique and URL-safe', () => {
  assert.equal(new Set(ARTICLE_SLUGS).size, ARTICLE_SLUGS.length);
  for (const slug of ARTICLE_SLUGS) {
    assert.match(slug, /^[a-z0-9]+(?:-[a-z0-9]+)*$/);
  }
});

test('articles are complete and use a known category', () => {
  for (const article of [...en, ...vi]) {
    assert.ok(ARTICLE_CATEGORIES.includes(article.category), article.slug);
    assert.ok(article.title.trim(), article.slug);
    assert.ok(article.excerpt.trim(), article.slug);
    assert.ok(article.content.trim().length > 500, article.slug);
    assert.ok(article.readMinutes > 0, article.slug);
    assert.match(article.publishedAt, /^\d{4}-\d{2}-\d{2}$/);
  }
});

test('article HTML carries no scripts or inline event handlers', () => {
  for (const article of [...en, ...vi]) {
    assert.doesNotMatch(article.content, /<script|javascript:|\son[a-z]+\s*=/i, article.slug);
  }
});

test('locales without their own articles fall back to English', () => {
  for (const locale of ['ja', 'ko', 'zh-CN', 'zh-TW', 'unknown']) {
    assert.equal(getArticles(locale), en);
  }
});

test('getArticleBySlug finds an article per locale and returns undefined for unknown slugs', () => {
  const slug = ARTICLE_SLUGS[0];
  assert.equal(getArticleBySlug(slug, 'vi')?.title, vi[0].title);
  assert.equal(getArticleBySlug(slug, 'ja')?.title, en[0].title);
  assert.equal(getArticleBySlug('1', 'en'), undefined);
});

test('getAdjacentArticles links neighbours and stops at both ends', () => {
  const first = getAdjacentArticles(ARTICLE_SLUGS[0], 'en');
  assert.equal(first.prev, null);
  assert.equal(first.next?.slug, ARTICLE_SLUGS[1]);

  const last = getAdjacentArticles(ARTICLE_SLUGS[ARTICLE_SLUGS.length - 1], 'en');
  assert.equal(last.next, null);
  assert.equal(last.prev?.slug, ARTICLE_SLUGS[ARTICLE_SLUGS.length - 2]);
});

test('formatArticleDate renders the calendar date in the reader locale, never shifted by time zone', () => {
  assert.equal(formatArticleDate('2026-12-05', 'en'), 'Dec 5, 2026');
  assert.match(formatArticleDate('2026-12-05', 'vi'), /5.*12.*2026/);
  assert.match(formatArticleDate('2026-12-31', 'ja'), /2026.*12.*31/);
});
