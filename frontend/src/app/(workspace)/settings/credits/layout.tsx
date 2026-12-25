import React from 'react';

import { ScopedIntlProvider } from '@/i18n/scoped-intl-provider';

/** Adds the texts about credits and buying, which no other page of the workspace needs. */
export default function CreditsLayout({ children }: { children: React.ReactNode }) {
  return <ScopedIntlProvider namespaces={['billing', 'credits']}>{children}</ScopedIntlProvider>;
}
