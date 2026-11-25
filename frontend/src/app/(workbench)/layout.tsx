/**
 * @file layout.tsx
 * @description Layout for the (workbench) Route Group.
 *
 * Enforces `density="compact"` and full viewport height (`100dvh`)
 * for technical workspace tools like the CV builder and ATS optimizer.
 */

import React from 'react';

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
    <div
      className={styles.workbenchWrapper}
      data-density="compact"
      data-viewport="100dvh"
    >
      {children}
    </div>
  );
}
