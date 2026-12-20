/**
 * @file layout.tsx
 * @description Root Application Layout.
 *
 * Implements the global HTML shell, imports design tokens and global styles,
 * sets up default SEO metadata, hosts the persistent Header and Footer.
 */

import { headers } from 'next/headers';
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
import { AmbientBackgroundLazy } from '@/components/ambient-background-lazy';
import { pickMessages } from '@/i18n/pick-messages';

export const metadata: Metadata = {
  title: {
    template: '%s | EzCV',
    default: 'EzCV — Free Resume Builder & Job Match Tool by Kassa',
  },
  description:
    'Build clean, easy-to-read resumes and cover letters, compare them with job descriptions, and download print-ready PDFs. Free, open-source, and private.',
  robots: {
    index: true,
    follow: true,
  },
};

/** Applies the saved theme before first paint (no dark flash for light-theme users). */
const THEME_BOOTSTRAP_SCRIPT =
  "try{var t=localStorage.getItem('theme');document.documentElement.setAttribute('data-theme',t==='light'?'light':'dark')}catch(e){document.documentElement.setAttribute('data-theme','dark')}";

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const locale = await getLocale();
  const messages = await getMessages();
  const nonce = (await headers()).get('x-nonce') ?? undefined;

  return (
    // The theme script below sets data-theme before React hydrates, so the attribute
    // differs from the server HTML by design.
    <html
      lang={locale}
      className={`${inter.className} ${jetbrainsMono.className}`}
      data-scroll-behavior="smooth"
      suppressHydrationWarning
    >
      <head>
        <script nonce={nonce} dangerouslySetInnerHTML={{ __html: THEME_BOOTSTRAP_SCRIPT }} />
      </head>
      <body>
        <NextIntlClientProvider locale={locale} messages={pickMessages(messages, ['common'])}>
          <Suspense fallback={null}>
            <AmbientBackgroundLazy />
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
