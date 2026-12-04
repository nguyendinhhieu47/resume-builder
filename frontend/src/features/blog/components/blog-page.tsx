/**
 * @file blog-page.tsx
 * @description Clean editorial blog page with pill category filter, search, and 3-column article grid.
 */

'use client';

import React, { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useLocale } from 'next-intl';
import { useShallowQueryParam } from '@/lib/url-state';
import { BlogHero } from './blog-hero';
import { BlogFilterBar } from './blog-filter-bar';
import { BlogArticlesGrid } from './blog-articles-grid';
import { getArticles } from '../lib/blog-data';

const BLOG_CATEGORIES = ['all', 'sys-design', 'ats-core', 'bare-metal'] as const;
type BlogCategory = (typeof BLOG_CATEGORIES)[number];

export interface BlogPageProps {
  onReadArticle?: (id: string) => void;
}

export function BlogPage({ onReadArticle }: BlogPageProps) {
  const router = useRouter();
  const locale = useLocale();
  const allArticles = getArticles(locale);
  const [selectedCategory, setSelectedCategory] = useShallowQueryParam('category', {
    defaultValue: 'all',
    allowedValues: BLOG_CATEGORIES,
  });
  const [searchQuery, setSearchQuery] = useState<string>('');

  const handleRead =
    onReadArticle ??
    ((id: string) => {
      router.push(`/blog/${id}`);
    });

  const filteredArticles = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return allArticles.filter((article) => {
      const matchesCategory = selectedCategory === 'all' || article.category === selectedCategory;
      if (!matchesCategory) return false;
      if (!query) return true;
      return (
        article.title.toLowerCase().includes(query) ||
        article.excerpt.toLowerCase().includes(query) ||
        article.categoryLabel.toLowerCase().includes(query)
      );
    });
  }, [allArticles, selectedCategory, searchQuery]);

  return (
    <div className="blog-page">
      <BlogHero />
      <BlogFilterBar
        activeCategory={selectedCategory}
        onSelectCategory={(cat) => setSelectedCategory(cat as BlogCategory)}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        visibleCount={filteredArticles.length}
        totalCount={allArticles.length}
      />
      <BlogArticlesGrid
        articles={filteredArticles}
        onReadArticle={handleRead}
      />
    </div>
  );
}
