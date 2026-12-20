/**
 * @file blog-page.tsx
 * @description Resume-writing guide listing: category filter, search, and article grid.
 */

'use client';

import React, { useMemo, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { useShallowQueryParam } from '@/lib/url-state';
import { BlogHero } from './blog-hero';
import { BlogFilterBar } from './blog-filter-bar';
import { BlogArticlesGrid } from './blog-articles-grid';
import { ARTICLE_CATEGORIES, getArticles } from '../lib/blog-data';

const BLOG_FILTERS = ['all', ...ARTICLE_CATEGORIES] as const;

export function BlogPage({ initialCategory }: { initialCategory?: string | string[] } = {}) {
  const locale = useLocale();
  const t = useTranslations('editorial.blogPage');
  const fallbackNotice = t('fallbackNotice');
  const allArticles = getArticles(locale);
  const [selectedCategory, setSelectedCategory] = useShallowQueryParam('category', {
    defaultValue: 'all',
    allowedValues: BLOG_FILTERS,
    initialValue: initialCategory,
  });
  const [searchQuery, setSearchQuery] = useState<string>('');

  const filteredArticles = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return allArticles.filter((article) => {
      if (selectedCategory !== 'all' && article.category !== selectedCategory) return false;
      if (!query) return true;
      return (
        article.title.toLowerCase().includes(query) ||
        article.excerpt.toLowerCase().includes(query)
      );
    });
  }, [allArticles, selectedCategory, searchQuery]);

  return (
    <div className="blog-page">
      <BlogHero />
      {fallbackNotice ? (
        <div className="blog-notice-wrap">
          <p className="blog-notice">{fallbackNotice}</p>
        </div>
      ) : null}
      <BlogFilterBar
        filters={BLOG_FILTERS}
        activeCategory={selectedCategory}
        onSelectCategory={(category) => setSelectedCategory(category as (typeof BLOG_FILTERS)[number])}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        visibleCount={filteredArticles.length}
        totalCount={allArticles.length}
      />
      {filteredArticles.length > 0 ? (
        <BlogArticlesGrid articles={filteredArticles} />
      ) : (
        <p className="blog-empty">{t('filterBar.empty')}</p>
      )}
    </div>
  );
}
