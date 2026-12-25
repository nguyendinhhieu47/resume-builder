import React from 'react';
import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import { ArrowLeft, ArrowRight, Languages, Plus } from 'lucide-react';
import { CardLink } from '@/components/card-link';
import { LinkButton } from '@/components/link-button';
import { cx } from '@/lib/cx';
import { ArticleCategoryIcon } from './category-icon';
import styles from './article-detail.module.css';
import tones from './category-tone.module.css';
import type { Article, ArticleLink } from '../lib/blog-data';
import { formatArticleDate } from '../lib/article-date';
import { foreignArticleLang } from '../lib/blog-list';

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
  const lang = foreignArticleLang(locale);
  const fallbackNotice = t('fallbackNotice');

  return (
    <article className={cx(styles.page, tones.tone)} data-category={article.category}>
      <nav className={styles.subbar} aria-label={t('detail.breadcrumbAria')}>
        <LinkButton href="/blog" variant="text" icon={<ArrowLeft />}>
          {t('detail.backNav')}
        </LinkButton>
        <Link href={`/blog?category=${article.category}`} className={styles.category}>
          <ArticleCategoryIcon category={article.category} size={18} />
          {t(`categories.${article.category}`)}
        </Link>
      </nav>

      <header className={styles.header}>
        <div className={styles.meta}>
          <time dateTime={article.publishedAt}>{formatArticleDate(article.publishedAt, locale)}</time>
          <span aria-hidden="true">·</span>
          <span>{t('card.readMinutes', { minutes: article.readMinutes })}</span>
        </div>
        <h1 className={styles.title} lang={lang}>
          {article.title}
        </h1>
      </header>

      {fallbackNotice ? (
        <p className={styles.notice}>
          <Languages size={20} aria-hidden="true" />
          {fallbackNotice}
        </p>
      ) : null}

      {/* Hand-written article HTML from the blog dataset, never user input. */}
      <div className={styles.content} lang={lang} dangerouslySetInnerHTML={{ __html: article.content }} />

      <aside className={styles.cta}>
        <div>
          <p className={styles.ctaTitle}>{t('detail.ctaTitle')}</p>
          <p>{t('detail.ctaDesc')}</p>
        </div>
        <LinkButton href="/dashboard?create=1" icon={<Plus />}>
          {t('detail.ctaButton')}
        </LinkButton>
      </aside>

      <nav className={styles.pager} aria-label={t('detail.pagerAria')}>
        {prevArticle ? (
          <CardLink href={`/blog/${prevArticle.slug}`} className={styles.pagerLink}>
            <span className={styles.pagerLabel}>
              <ArrowLeft size={16} aria-hidden="true" />
              {t('detail.prevArticle')}
            </span>
            <span className={styles.pagerTitle} lang={lang}>
              {prevArticle.title}
            </span>
          </CardLink>
        ) : null}
        {nextArticle ? (
          <CardLink href={`/blog/${nextArticle.slug}`} className={cx(styles.pagerLink, styles.next)}>
            <span className={styles.pagerLabel}>
              {t('detail.nextArticle')}
              <ArrowRight size={16} aria-hidden="true" />
            </span>
            <span className={styles.pagerTitle} lang={lang}>
              {nextArticle.title}
            </span>
          </CardLink>
        ) : null}
      </nav>
    </article>
  );
}
