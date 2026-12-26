/**
 * @file layout.tsx
 * @description Layout for the (workbench) Route Group.
 *
 * Enforces `density="compact"` and full viewport height (`100dvh`)
 * for technical workspace tools like the CV builder and ATS optimizer.
 */

import React from 'react';

import { ScopedIntlProvider } from '@/i18n/scoped-intl-provider';

import styles from './workbench-layout.module.css';

/**
 * WorkbenchLayout component.
 *
 * @param props - Layout props containing children
 * @returns React Server Component
 */
export default function WorkbenchLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <ScopedIntlProvider namespaces={['workbench', 'workspace.coverLetter', 'workspace.integrations', 'editorial.templates', 'credits']}>
      <div
        className={styles.workbenchWrapper}
        data-density="compact"
        data-viewport="100dvh"
      >
        {children}
      </div>
    </ScopedIntlProvider>
  );
}
