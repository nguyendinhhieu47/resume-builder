'use client';

import React from 'react';
import { useTranslations } from 'next-intl';
import { Search } from 'lucide-react';
import { PillTabs } from '@/components/pill-tabs';

interface BlogFilterBarProps {
  /** 'all' followed by the article categories, in display order. */
  filters: readonly string[];
  activeCategory: string;
  onSelectCategory: (category: string) => void;
  searchQuery: string;
  onSearchChange: (query: string) => void;
  visibleCount: number;
  totalCount: number;
}

export function BlogFilterBar({
  filters,
  activeCategory,
  onSelectCategory,
  searchQuery,
  onSearchChange,
  visibleCount,
  totalCount,
}: BlogFilterBarProps) {
  const t = useTranslations('editorial.blogPage');

  const items = filters.map((id) => ({
    id,
    label: id === 'all' ? t('filterBar.all') : t(`categories.${id}`),
  }));

  return (
    <div className="blog-toolbar-wrap">
      <div className="blog-filter-bar">
        <PillTabs
          items={items}
          value={activeCategory}
          onChange={onSelectCategory}
          ariaLabel={t('filterBar.categoriesAria')}
        />

        <label className="blog-search-box">
          <Search size={15} className="blog-search-box__icon" aria-hidden="true" />
          <input
            type="search"
            className="blog-search-box__input"
            placeholder={t('filterBar.searchPlaceholder')}
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            aria-label={t('filterBar.searchAria')}
          />
        </label>
      </div>

      <div className="blog-count-line" aria-live="polite">
        {t('filterBar.showingSummary', { visible: visibleCount, total: totalCount })}
      </div>
    </div>
  );
}
