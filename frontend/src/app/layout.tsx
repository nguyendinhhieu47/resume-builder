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
import { Google_Sans_Flex, JetBrains_Mono } from 'next/font/google';
import { NextIntlClientProvider } from 'next-intl';
import { getLocale, getMessages } from 'next-intl/server';

// ROND is the roundness axis the design system sets to 100 (tokens.css).
const uiFont = Google_Sans_Flex({
  subsets: ['latin', 'latin-ext', 'vietnamese'],
  axes: ['ROND'],
  display: 'swap',
  variable: '--font-ui',
});

const codeFont = JetBrains_Mono({
  subsets: ['latin', 'latin-ext', 'vietnamese'],
  display: 'swap',
  variable: '--font-code',
});

import '@/styles/globals.css';
import { Header } from '@/components/header';
import { Footer } from '@/components/footer';
import { AmbientBackgroundLazy } from '@/components/ambient-background-lazy';
import { pickMessages } from '@/i18n/pick-messages';
import { THEME_BOOTSTRAP_SCRIPT } from '@/lib/theme-bootstrap';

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
      className={`${uiFont.variable} ${codeFont.variable}`}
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
