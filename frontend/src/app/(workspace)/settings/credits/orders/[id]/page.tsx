/**
 * @file page.tsx
 * @description One purchase of AI credits, at an address of its own: a reload or another device
 * shows the same order.
 */

import type { Metadata } from 'next';
import React from 'react';
import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';

import { OrderView } from '@/features/ai-credits/components/order-view';
import { orderPath, returnPath } from '@/features/ai-credits/lib/shop-paths';
import { readSessionUser } from '@/lib/auth/session';
import { loginPath } from '@/lib/redirect';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('billing.order');
  return { title: t('title'), robots: { index: false } };
}

interface OrderPageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ from?: string | string[] }>;
}

export default async function OrderPage({ params, searchParams }: OrderPageProps) {
  const { id } = await params;
  const from = returnPath((await searchParams).from);

  // Whoever has this address has an account, so a guest signs in too. See the page of the credits.
  const user = await readSessionUser();
  if (!user || user.isAnonymous) redirect(loginPath(orderPath(id, from)));

  return <OrderView key={id} id={id} from={from} />;
}
