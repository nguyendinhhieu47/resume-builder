/**
 * @file page.tsx
 * @description Dynamic blog article detail page in (editorial) Route Group.
 *
 * 100% Server Component in the Thin Routing Layer.
 * Resolves article from `ARTICLES` dataset by id or slug, sets up SEO metadata,
 * and renders the interactive `ArticleDetailPage` feature component.
 */

import type { Metadata } from 'next';
import React from 'react';
import { notFound } from 'next/navigation';
import { getLocale } from 'next-intl/server';

import { ARTICLES, ArticleDetailPage, getArticleById, getArticles } from '@/features/blog';

interface BlogPostPageProps {
  params: Promise<{
    slug: string;
  }>;
}

export async function generateStaticParams() {
  return ARTICLES.map((article) => ({
    slug: article.id,
  }));
}

export async function generateMetadata({
  params,
}: BlogPostPageProps): Promise<Metadata> {
  const { slug } = await params;
  const locale = await getLocale();
  const article = getArticleById(slug, locale) || getArticleById(slug, 'en') || ARTICLES[0];
  const isVi = locale === 'vi';

  return {
    title: `${article.title} — ${isVi ? 'Phân Tích Kỹ Thuật' : 'Engineering Deep Dive'}`,
    description: article.excerpt,
  };
}

export default async function BlogPostPage({ params }: BlogPostPageProps) {
  const { slug } = await params;
  const locale = await getLocale();
  const article = getArticleById(slug, locale) || getArticleById(slug, 'en');

  if (!article) {
    notFound();
  }

  const allArticles = getArticles(locale);
  const currentIndex = allArticles.findIndex((a) => a.id === article.id);
  const prev = currentIndex > 0 ? allArticles[currentIndex - 1] : null;
  const next =
    currentIndex >= 0 && currentIndex < allArticles.length - 1 ? allArticles[currentIndex + 1] : null;

  return (
    <ArticleDetailPage
      article={article}
      prevArticle={prev && { id: prev.id, index: prev.index }}
      nextArticle={next && { id: next.id, index: next.index }}
    />
  );
}
