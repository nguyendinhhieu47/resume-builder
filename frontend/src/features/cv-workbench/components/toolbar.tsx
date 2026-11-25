/**
 * @file toolbar.tsx
 * @description Leaf Client Component providing workspace controls.
 *
 * Allows toggling between Human View and Machine X-Ray view,
 * triggering PDF compilation, and refreshing AST analytics.
 */

'use client';

import React from 'react';

import styles from './toolbar.module.css';

/**
 * Properties for Toolbar component.
 */
export interface ToolbarProps {
  /** Whether X-Ray inspection is active */
  isXrayActive: boolean;
  /** Callback fired when user toggles X-Ray inspection */
  onToggleXray: () => void;
  /** Callback fired when user triggers PDF compilation */
  onCompilePdf: () => void;
  /** Whether an operation is currently pending */
  isCompiling?: boolean;
}

/**
 * Toolbar provides workbench action buttons and mode toggles.
 *
 * @param props - ToolbarProps
 * @returns React Client Component
 */
export function Toolbar({
  isXrayActive,
  onToggleXray,
  onCompilePdf,
  isCompiling = false,
}: ToolbarProps) {
  return (
    <div className={styles.toolbar}>
      <div className={styles.leftGroup}>
        <button
          type="button"
          onClick={onToggleXray}
          className={`${styles.button} ${isXrayActive ? styles.buttonActive : ''}`}
          title="Toggle Machine X-Ray Mode (Shortcut: Alt + X)"
        >
          <span>[ALT+X]</span>
          <span>{isXrayActive ? 'Machine View' : 'Human View'}</span>
        </button>
      </div>

      <div className={styles.rightGroup}>
        <button
          type="button"
          onClick={onCompilePdf}
          disabled={isCompiling}
          className={`${styles.button} ${styles.actionButton}`}
        >
          {isCompiling ? 'Compiling PDF...' : 'Compile Production PDF'}
        </button>
      </div>
    </div>
  );
}
