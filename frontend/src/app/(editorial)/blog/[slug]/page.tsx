/**
 * @file page.tsx
 * @description Resume-writing guide detail page in the (editorial) route group.
 *
 * Thin server route: resolves the guide by slug in the reader's locale (English
 * when the locale has no translation), sets SEO metadata, and renders the
 * `ArticleDetailPage` feature component.
 */

import type { Metadata } from 'next';
import React from 'react';
import { notFound } from 'next/navigation';
import { getLocale } from 'next-intl/server';

import {
  ARTICLE_SLUGS,
  ArticleDetailPage,
  getAdjacentArticles,
  getArticleBySlug,
} from '@/features/blog';

interface BlogPostPageProps {
  params: Promise<{
    slug: string;
  }>;
}

export const dynamicParams = false;

export function generateStaticParams() {
  return ARTICLE_SLUGS.map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: BlogPostPageProps): Promise<Metadata> {
  const { slug } = await params;
  const article = getArticleBySlug(slug, await getLocale());
  if (!article) return {};

  return {
    title: article.title,
    description: article.excerpt,
    openGraph: {
      type: 'article',
      title: article.title,
      description: article.excerpt,
      publishedTime: article.publishedAt,
    },
  };
}

export default async function BlogPostPage({ params }: BlogPostPageProps) {
  const { slug } = await params;
  const locale = await getLocale();
  const article = getArticleBySlug(slug, locale);

  if (!article) {
    notFound();
  }

  const { prev, next } = getAdjacentArticles(article.slug, locale);

  return <ArticleDetailPage article={article} prevArticle={prev} nextArticle={next} />;
}
