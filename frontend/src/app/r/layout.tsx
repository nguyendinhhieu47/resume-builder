import React from 'react';

import { ScopedIntlProvider } from '@/i18n/scoped-intl-provider';

export default function PublicShareLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <ScopedIntlProvider namespaces={['workspace', 'workbench']}>
      {children}
    </ScopedIntlProvider>
  );
}
