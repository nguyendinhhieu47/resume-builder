/**
 * @file index.ts
 * @description Public API barrel export for blog feature module.
 */

export { BlogPage } from './components/blog-page';
export { ArticleDetailPage } from './components/article-detail-page';
export type { ArticleDetailPageProps } from './components/article-detail-page';
export {
  ARTICLE_CATEGORIES,
  ARTICLE_SLUGS,
  formatArticleDate,
  getAdjacentArticles,
  getArticleBySlug,
  getArticles,
} from './lib/blog-data';
export type { Article, ArticleCategory, ArticleLink } from './lib/blog-data';
