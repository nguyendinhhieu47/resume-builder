/**
 * @file page.tsx
 * @description Technical Engineering Articles & RFCs Listing Page.
 *
 * 100% Server Component in the Thin Routing Layer.
 * Renders the tactile schematic BlogPage feature component.
 */

import type { Metadata } from 'next';
import React from 'react';
import { getLocale } from 'next-intl/server';

import { BlogPage } from '@/features/blog';

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  const isVi = locale === 'vi';

  return {
    title: isVi
      ? 'Bài Viết Kỹ Thuật & Thiết Kế Hệ Thống'
      : 'Engineering Articles & System Design',
    description: isVi
      ? 'Phân tích chuyên sâu về hệ thống phân tán, bộ phân tích cú pháp CV chuẩn ATS, triệt tiêu PageCache và hiệu năng bare-metal.'
      : 'Deep dives into high-throughput systems, ATS vector search kernels, PageCache elimination, and bare-metal performance.',
  };
}

export default function BlogListingPage() {
  return <BlogPage />;
}
