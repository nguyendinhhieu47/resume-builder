import React from 'react';
import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import { cx } from '@/lib/cx';
import { ArticleCategoryIcon } from './category-icon';
import styles from './blog-list.module.css';
import tones from './category-tone.module.css';
import { formatArticleDate } from '../lib/article-date';
import type { ArticleSummary } from '../lib/blog-list';

export function BlogCard({ article, lang }: { article: ArticleSummary; lang?: string }) {
  const locale = useLocale();
  const t = useTranslations('editorial.blogPage');

  return (
    <Link href={`/blog/${article.slug}`} className={cx(styles.card, tones.tone)} data-category={article.category}>
      <span className={styles.cover}>
        <ArticleCategoryIcon category={article.category} size={52} />
      </span>
      <div className={styles.body}>
        <span className={styles.meta}>
          <span>{t(`categories.${article.category}`)}</span>
          <span aria-hidden="true">·</span>
          <time dateTime={article.publishedAt}>{formatArticleDate(article.publishedAt, locale)}</time>
          <span aria-hidden="true">·</span>
          <span>{t('card.readMinutes', { minutes: article.readMinutes })}</span>
        </span>
        <h2 className={styles.cardTitle} lang={lang}>
          {article.title}
        </h2>
        <span className={styles.excerpt} lang={lang}>
          {article.excerpt}
        </span>
      </div>
    </Link>
  );
}
