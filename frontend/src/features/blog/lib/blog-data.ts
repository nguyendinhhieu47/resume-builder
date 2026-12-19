import { ARTICLES_EN } from './articles-en.ts';
import { ARTICLES_VI } from './articles-vi.ts';
import type { Article, ArticleLink } from './article-types.ts';

export { ARTICLE_CATEGORIES } from './article-types.ts';
export type { Article, ArticleCategory, ArticleLink } from './article-types.ts';

/** Slugs of every article, in display order (newest first). */
export const ARTICLE_SLUGS: string[] = ARTICLES_EN.map((article) => article.slug);

/** Articles for a UI locale. Only English and Vietnamese are written; other locales read English. */
export function getArticles(locale: string = 'en'): Article[] {
  return locale === 'vi' ? ARTICLES_VI : ARTICLES_EN;
}

export function getArticleBySlug(slug: string, locale: string = 'en'): Article | undefined {
  return getArticles(locale).find((article) => article.slug === slug);
}

export function getAdjacentArticles(
  slug: string,
  locale: string = 'en'
): { prev: ArticleLink | null; next: ArticleLink | null } {
  const articles = getArticles(locale);
  const index = articles.findIndex((article) => article.slug === slug);
  const toLink = (article: Article | undefined): ArticleLink | null =>
    article ? { slug: article.slug, title: article.title } : null;
  if (index === -1) return { prev: null, next: null };
  return { prev: toLink(articles[index - 1]), next: toLink(articles[index + 1]) };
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
