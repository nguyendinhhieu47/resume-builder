/**
 * @file scoped-intl-provider.tsx
 * @description Server component that nests a NextIntlClientProvider carrying only
 * the shared `common` namespace plus the namespaces a route group needs.
 * A nested provider replaces (does not merge) the parent's messages, so `common`
 * is always included to keep header/footer-style strings resolvable.
 */

import React from 'react';
import { NextIntlClientProvider } from 'next-intl';
import { getLocale, getMessages } from 'next-intl/server';

import { pickMessages } from './pick-messages';

export async function ScopedIntlProvider({
  namespaces,
  children,
}: {
  namespaces: string[];
  children: React.ReactNode;
}) {
  const [locale, messages] = await Promise.all([getLocale(), getMessages()]);
  return (
    <NextIntlClientProvider
      locale={locale}
      messages={pickMessages(messages, ['common', ...namespaces])}
    >
      {children}
    </NextIntlClientProvider>
  );
}
