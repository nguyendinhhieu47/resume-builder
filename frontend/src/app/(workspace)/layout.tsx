import React from 'react';
import { WorkspaceShell } from '@/components/workspace-shell';
import { ScopedIntlProvider } from '@/i18n/scoped-intl-provider';

export default function WorkspaceLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <ScopedIntlProvider namespaces={['workspace', 'editorial.templates']}>
      <WorkspaceShell>{children}</WorkspaceShell>
    </ScopedIntlProvider>
  );
}
