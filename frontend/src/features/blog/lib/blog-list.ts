import { ARTICLE_CATEGORIES, type Article, type ArticleCategory } from './article-types.ts';

/** What the listing needs of an article: the body stays on the server. */
export type ArticleSummary = Omit<Article, 'content'>;

export type CategoryFilter = ArticleCategory | 'all';

export const CATEGORY_FILTERS: readonly CategoryFilter[] = ['all', ...ARTICLE_CATEGORIES];

export function toSummaries(articles: readonly Article[]): ArticleSummary[] {
  return articles.map(({ slug, category, publishedAt, readMinutes, title, excerpt }) => ({
    slug,
    category,
    publishedAt,
    readMinutes,
    title,
    excerpt,
  }));
}

/** Reads `?category=`; an unknown or missing value shows everything. */
export function parseCategory(value: string | string[] | undefined): CategoryFilter {
  const raw = Array.isArray(value) ? value[0] : value;
  return CATEGORY_FILTERS.find((filter) => filter === raw) ?? 'all';
}

export function countByCategory(
  articles: readonly Pick<Article, 'category'>[]
): Record<CategoryFilter, number> {
  const counts: Record<CategoryFilter, number> = { all: articles.length, basics: 0, ats: 0, writing: 0 };
  for (const article of articles) counts[article.category] += 1;
  return counts;
}

/** Composed and decomposed Vietnamese (or kana) must compare equal. */
const fold = (text: string) => text.normalize('NFC').toLowerCase();

export function filterArticles<T extends ArticleSummary>(
  articles: readonly T[],
  category: CategoryFilter,
  search: string
): T[] {
  const query = fold(search.trim());
  return articles.filter(
    (article) =>
      (category === 'all' || article.category === category) &&
      (!query || fold(article.title).includes(query) || fold(article.excerpt).includes(query))
  );
}

/**
 * The `lang` to put on article text when it is not in the reader's language: only English
 * and Vietnamese are written (see `getArticles`), other locales read English.
 */
export function foreignArticleLang(locale: string): 'en' | undefined {
  return locale === 'vi' || locale === 'en' ? undefined : 'en';
}

/**
 * Formats an article's YYYY-MM-DD date for the reader's locale. Pinned to UTC so the
 * server and the browser print the same day whatever their own time zones are.
 */
export function formatArticleDate(isoDate: string, locale: string = 'en'): string {
  return new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' }).format(
    new Date(`${isoDate}T00:00:00Z`)
  );
}
