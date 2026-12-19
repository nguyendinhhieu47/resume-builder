/**
 * @file layout.tsx
 * @description Layout for the (editorial) Route Group.
 *
 * Configured with `density="spacious"` for long-form reading and technical documentation.
 */

import React from 'react';

import { ScopedIntlProvider } from '@/i18n/scoped-intl-provider';

export default function EditorialLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <ScopedIntlProvider namespaces={['editorial']}>
      <div data-density="spacious">{children}</div>
    </ScopedIntlProvider>
  );
}
