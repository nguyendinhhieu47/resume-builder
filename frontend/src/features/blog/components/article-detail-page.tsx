import React from 'react';
import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import { formatArticleDate, type Article, type ArticleLink } from '../lib/blog-data';

export interface ArticleDetailPageProps {
  article: Article;
  /** Neighbouring guides, resolved by the route so this component stays data-free. */
  prevArticle?: ArticleLink | null;
  nextArticle?: ArticleLink | null;
}

export function ArticleDetailPage({
  article,
  prevArticle = null,
  nextArticle = null,
}: ArticleDetailPageProps) {
  const locale = useLocale();
  const t = useTranslations('editorial.blogPage');
  const categoryLabel = t(`categories.${article.category}`);

  return (
    <article className="article-page">
      <nav className="article-page__subbar" aria-label={t('detail.breadcrumbAria')}>
        <Link href="/blog" className="article-page__back-btn">
          <span aria-hidden="true">←</span>
          <span>{t('detail.backNav')}</span>
        </Link>
        <Link href={`/blog?category=${article.category}`} className="tag">
          {categoryLabel}
        </Link>
      </nav>

      <div className="article-page__container">
        <header className="article-page__header">
          <div className="article-page__meta-grid">
            <span>{categoryLabel}</span>
            <span aria-hidden="true">·</span>
            <time dateTime={article.publishedAt}>{formatArticleDate(article.publishedAt, locale)}</time>
            <span aria-hidden="true">·</span>
            <span>{t('card.readMinutes', { minutes: article.readMinutes })}</span>
          </div>

          <h1 className="article-page__title">{article.title}</h1>
        </header>

        {/* Hand-written article HTML from the blog dataset, never user input. */}
        <div
          className="article-page__content"
          dangerouslySetInnerHTML={{ __html: article.content }}
        />

        <aside className="article-page__cta">
          <div>
            <p className="article-page__cta-title">{t('detail.ctaTitle')}</p>
            <p className="article-page__cta-desc">{t('detail.ctaDesc')}</p>
          </div>
          <Link href="/dashboard?create=1" className="btn btn--primary">
            {t('detail.ctaButton')}
          </Link>
        </aside>

        <nav className="article-page__nav-footer" aria-label={t('detail.pagerAria')}>
          {prevArticle ? (
            <Link href={`/blog/${prevArticle.slug}`} className="article-page__pager">
              <span className="article-page__pager-label">← {t('detail.prevArticle')}</span>
              <span className="article-page__pager-title">{prevArticle.title}</span>
            </Link>
          ) : (
            <span />
          )}
          {nextArticle ? (
            <Link
              href={`/blog/${nextArticle.slug}`}
              className="article-page__pager article-page__pager--next"
            >
              <span className="article-page__pager-label">{t('detail.nextArticle')} →</span>
              <span className="article-page__pager-title">{nextArticle.title}</span>
            </Link>
          ) : null}
        </nav>
      </div>
    </article>
  );
}
