/**
 * @file layout.tsx
 * @description Root Application Layout.
 *
 * Implements the global HTML shell, imports design tokens and global styles,
 * sets up default SEO metadata, hosts the persistent Header and Footer.
 */

import type { Metadata } from 'next';
import React, { Suspense } from 'react';
import { Inter, JetBrains_Mono } from 'next/font/google';
import { NextIntlClientProvider } from 'next-intl';
import { getLocale, getMessages } from 'next-intl/server';

const inter = Inter({
  subsets: ['latin', 'vietnamese'],
  weight: ['300', '400', '500', '600', '700', '900'],
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin', 'vietnamese'],
  weight: ['400', '500', '600'],
  display: 'swap',
});

import '@/styles/globals.css';
import { Header } from '@/components/header';
import { Footer } from '@/components/footer';
import { AmbientBackground } from '@/components/ghost-fibers';

export const metadata: Metadata = {
  title: {
    template: '%s | EzCV',
    default: 'EzCV — Free ATS CV Builder & Resume Optimizer by Kassa',
  },
  description:
    'Craft Harvard-standard ATS resumes, score your profile against real job descriptions, and fix missing skills with semantic matching. Free, open-source, and client-side private.',
  robots: {
    index: true,
    follow: true,
  },
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const locale = await getLocale();
  const messages = await getMessages();

  return (
    <html lang={locale} className={`${inter.className} ${jetbrainsMono.className}`}>
      <body>
        <NextIntlClientProvider locale={locale} messages={messages}>
          <Suspense fallback={null}>
            <AmbientBackground />
          </Suspense>
          <div className="app-layout">
            <Header />
            <main>{children}</main>
            <Footer />
          </div>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
