/**
 * @file blog-page.tsx
 * @description Resume-writing guide listing. Picks the articles on the server, so the
 * article bodies never reach the browser; `BlogBrowser` does the filtering and search.
 */

import React from 'react';
import { useLocale } from 'next-intl';
import { BlogBrowser } from './blog-browser';
import { getArticles } from '../lib/blog-data';
import { parseCategory, toSummaries } from '../lib/blog-list';

export function BlogPage({ initialCategory }: { initialCategory?: string | string[] } = {}) {
  const locale = useLocale();

  return (
    <BlogBrowser articles={toSummaries(getArticles(locale))} category={parseCategory(initialCategory)} />
  );
}
