'use client';

import React from 'react';
import { useTranslations } from 'next-intl';
import { Search } from 'lucide-react';
import { PillTabs } from '@/components/pill-tabs';

interface BlogFilterBarProps {
  activeCategory: string;
  onSelectCategory: (cat: string) => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  visibleCount: number;
  totalCount: number;
}

export function BlogFilterBar({
  activeCategory,
  onSelectCategory,
  searchQuery,
  onSearchChange,
  visibleCount,
  totalCount,
}: BlogFilterBarProps) {
  const t = useTranslations('editorial.blogPage.filterBar');

  const categories = [
    { id: 'all', label: t('all') },
    { id: 'sys-design', label: t('sysDesign') },
    { id: 'ats-core', label: t('atsCore') },
    { id: 'bare-metal', label: t('bareMetal') },
  ];

  return (
    <div className="blog-toolbar-wrap">
      <div className="blog-filter-bar">
        <PillTabs
          items={categories}
          value={activeCategory}
          onChange={onSelectCategory}
          ariaLabel="Blog categories"
        />

        <label className="blog-search-box">
          <Search size={15} className="blog-search-box__icon" aria-hidden="true" />
          <input
            type="search"
            className="blog-search-box__input"
            placeholder="Search articles..."
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            aria-label="Search articles"
          />
        </label>
      </div>

      <div className="blog-count-line" id="filter-summary-count">
        Showing <strong>{visibleCount}</strong> of <strong>{totalCount}</strong> articles
      </div>
    </div>
  );
}
