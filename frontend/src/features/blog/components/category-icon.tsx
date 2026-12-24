import React from 'react';
import { ListOrdered, PencilLine, ScanSearch, type LucideIcon } from 'lucide-react';
import type { ArticleCategory } from '../lib/article-types';

const ICONS: Record<ArticleCategory, LucideIcon> = {
  basics: ListOrdered,
  ats: ScanSearch,
  writing: PencilLine,
};

/** Decorative: the category's name is always written next to it. */
export function ArticleCategoryIcon({ category, size }: { category: ArticleCategory; size: number }) {
  const Icon = ICONS[category];
  return <Icon size={size} aria-hidden="true" />;
}
