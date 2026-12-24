'use client';

import type { ReactNode } from 'react';

import { BackLink, type EditorBack } from './back-link';
import styles from './editor-top-bar.module.css';

export interface EditorTopBarProps {
  title: ReactNode;
  status: ReactNode;
  actions: ReactNode;
  /** Shown below 900px, where the rail is hidden. */
  back: EditorBack;
}

/** The editor's header: name, save status and actions. */
export function EditorTopBar({ title, status, actions, back }: EditorTopBarProps) {
  return (
    <header className={styles.bar}>
      <BackLink back={back} className={styles.back} />
      <div className={styles.heading}>
        <div className={styles.title}>{title}</div>
        {status}
      </div>
      <div className={styles.actions}>{actions}</div>
    </header>
  );
}
