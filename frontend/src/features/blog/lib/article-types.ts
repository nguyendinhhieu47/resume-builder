export const ARTICLE_CATEGORIES = ['basics', 'ats', 'writing'] as const;

export type ArticleCategory = (typeof ARTICLE_CATEGORIES)[number];

export interface Article {
  /** Language-neutral URL segment shared by every translation of the article. */
  slug: string;
  category: ArticleCategory;
  /** ISO date, YYYY-MM-DD. */
  publishedAt: string;
  readMinutes: number;
  title: string;
  excerpt: string;
  /** Trusted, hand-written HTML rendered as the article body. */
  content: string;
}

export type ArticleLink = Pick<Article, 'slug' | 'title'>;
