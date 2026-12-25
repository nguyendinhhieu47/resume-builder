'use client';

import React, { useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { Languages, Search, SearchX } from 'lucide-react';
import fieldStyles from '@/components/field/field.module.css';
import { NativeButton } from '@/components/native-button';
import { cx } from '@/lib/cx';
import { BlogCard } from './blog-card';
import styles from './blog-list.module.css';
import {
  CATEGORY_FILTERS,
  countByCategory,
  filterArticles,
  foreignArticleLang,
  parseCategory,
  type ArticleSummary,
} from '../lib/blog-list';

export interface BlogBrowserProps {
  articles: ArticleSummary[];
}

export function BlogBrowser({ articles }: BlogBrowserProps) {
  const t = useTranslations('editorial.blogPage');
  const lang = foreignArticleLang(useLocale());
  const category = parseCategory(useSearchParams().get('category') ?? undefined);
  const [search, setSearch] = useState('');
  const searchRef = useRef<HTMLInputElement>(null);
  const visible = filterArticles(articles, category, search);
  const counts = countByCategory(articles);
  const fallbackNotice = t('fallbackNotice');

  const clearSearch = () => {
    setSearch('');
    // The button that was pressed goes away.
    searchRef.current?.focus();
  };

  return (
    <div className={styles.page}>
      <header className={styles.top}>
        <h1 className={styles.title}>{t('hero.title')}</h1>
        <div className={cx(fieldStyles.field, fieldStyles.outlined, fieldStyles.hideLabel, styles.search)}>
          <label className={fieldStyles.container}>
            <span className={fieldStyles.icon} aria-hidden="true">
              <Search />
            </span>
            <span className={fieldStyles.control}>
              <input
                ref={searchRef}
                type="search"
                className={fieldStyles.input}
                placeholder={t('filterBar.searchPlaceholder')}
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
              <span className={fieldStyles.label}>{t('filterBar.searchAria')}</span>
            </span>
          </label>
        </div>
      </header>

      <nav className={styles.filters} aria-label={t('filterBar.categoriesAria')}>
        {CATEGORY_FILTERS.map((filter) => {
          const href = filter === 'all' ? '/blog' : `/blog?category=${filter}`;
          return (
            <Link
              key={filter}
              href={href}
              prefetch={false}
              // Every article is here already: only the address changes, without asking the server.
              onNavigate={(event) => {
                event.preventDefault();
                window.history.replaceState(null, '', href);
              }}
              className={styles.filter}
              aria-current={filter === category ? 'true' : undefined}
            >
              {filter === 'all' ? t('filterBar.all') : t(`categories.${filter}`)}
              <span className={styles.count}>{counts[filter]}</span>
            </Link>
          );
        })}
      </nav>

      {fallbackNotice ? (
        <p className={styles.notice}>
          <Languages size={20} aria-hidden="true" />
          {fallbackNotice}
        </p>
      ) : null}

      {/* Always mounted, so screen readers hear the count change; shown while searching. */}
      <p className={search.trim() ? styles.summary : styles.srOnly} aria-live="polite">
        {t('filterBar.showingSummary', { visible: visible.length, total: articles.length })}
      </p>

      {visible.length > 0 ? (
        <ul className={styles.posts}>
          {visible.map((article) => (
            <li key={article.slug} className={styles.post}>
              <BlogCard article={article} lang={lang} />
            </li>
          ))}
        </ul>
      ) : (
        <div className={styles.empty}>
          <SearchX size={40} aria-hidden="true" />
          <p>{t('filterBar.empty')}</p>
          {search ? (
            <NativeButton variant="tonal" onClick={clearSearch}>
              {t('filterBar.clear')}
            </NativeButton>
          ) : null}
        </div>
      )}
    </div>
  );
}
