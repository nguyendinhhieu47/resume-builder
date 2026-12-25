/**
 * @file layout.tsx
 * @description Root Application Layout.
 *
 * Implements the global HTML shell, imports design tokens and global styles,
 * sets up default SEO metadata, hosts the persistent Header and Footer.
 */

import { headers } from 'next/headers';
import type { Metadata } from 'next';
import React from 'react';
import { Google_Sans_Flex, JetBrains_Mono } from 'next/font/google';
import { NextIntlClientProvider } from 'next-intl';
import { getLocale, getMessages, getTranslations } from 'next-intl/server';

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
import { AriaProvider } from '@/components/aria-provider';
import { Header } from '@/components/header';
import { Footer } from '@/components/footer';
import { SnackbarRegion } from '@/components/snackbar';
import { pickMessages } from '@/i18n/pick-messages';
import { THEME_BOOTSTRAP_SCRIPT } from '@/lib/theme-bootstrap';

export const metadata: Metadata = {
  title: {
    template: '%s | EzCV',
    default: 'EzCV — Build an ATS CV and download the PDF for free',
  },
  description:
    'Build clean, easy-to-read resumes and cover letters, compare them with job descriptions, and download print-ready PDFs. Building a CV and downloading the PDF are free. Open-source and private.',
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
  const tSnackbar = await getTranslations('common.snackbar');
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
          <AriaProvider locale={locale}>
            <div className="app-layout">
              <Header />
              <main>{children}</main>
              <Footer />
            </div>
            <SnackbarRegion aria-label={tSnackbar('regionLabel')} />
          </AriaProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
