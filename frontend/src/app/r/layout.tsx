import React from 'react';

import { ScopedIntlProvider } from '@/i18n/scoped-intl-provider';

export default function PublicShareLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <ScopedIntlProvider namespaces={[
        'workspace.publicViewer',
        'workbench.awards',
        'workbench.basics',
        'workbench.canvas',
        'workbench.certifications',
        'workbench.languages',
        'workbench.references',
        'workbench.sections',
        'workbench.volunteer',
      ]}>
      {children}
    </ScopedIntlProvider>
  );
}
