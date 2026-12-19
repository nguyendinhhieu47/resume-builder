'use client';

import React from 'react';
import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import { formatArticleDate, getArticles, type Article } from '../lib/blog-data';

export interface BlogArticlesGridProps {
  articles: Article[];
}

export function BlogArticlesGrid({ articles }: BlogArticlesGridProps) {
  const locale = useLocale();
  const t = useTranslations('editorial.blogPage');
  // Number each guide by its place in the full list, so filtering does not renumber cards.
  const order = getArticles(locale).map((article) => article.slug);

  return (
    <section id="articles" className="blog-grid">
      {articles.map((article) => {
        const number = String(order.indexOf(article.slug) + 1).padStart(2, '0');
        return (
          <Link
            key={article.slug}
            href={`/blog/${article.slug}`}
            className="blog-card"
            data-category={article.category}
          >
            <div className="blog-card__cover" aria-hidden="true">
              <span className="blog-card__cover-cat">{t(`categories.${article.category}`)}</span>
              <span className="blog-card__cover-num">{number}</span>
            </div>

            <div className="blog-card__body">
              <h2 className="blog-card__title">{article.title}</h2>
              <p className="blog-card__excerpt">{article.excerpt}</p>
              <div className="blog-card__meta">
                <span className="blog-card__cat">{t(`categories.${article.category}`)}</span>
                <span className="blog-card__meta-divider">·</span>
                <time dateTime={article.publishedAt}>
                  {formatArticleDate(article.publishedAt, locale)}
                </time>
                <span className="blog-card__meta-divider">·</span>
                <span>{t('card.readMinutes', { minutes: article.readMinutes })}</span>
              </div>
            </div>
          </Link>
        );
      })}
    </section>
  );
}
