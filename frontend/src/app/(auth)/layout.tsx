/**
 * @file layout.tsx
 * @description Layout for the (auth) Route Group.
 *
 * Dedicated layout for authentication pages (Login, Register).
 * Centers content in a focused security card frame.
 */

import React from 'react';

import { ScopedIntlProvider } from '@/i18n/scoped-intl-provider';

import styles from './auth-layout.module.css';

/**
 * AuthLayout component.
 *
 * @param props - Layout props containing children
 * @returns React Server Component
 */
export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <ScopedIntlProvider namespaces={['workspace']}>
      <div className={styles.authWrapper}>
        <div className={styles.authCard}>{children}</div>
      </div>
    </ScopedIntlProvider>
  );
}
