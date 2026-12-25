import type { ReactNode } from 'react';
import { TriangleAlert } from 'lucide-react';

import styles from './editor-banner.module.css';

export interface EditorBannerProps {
  text: ReactNode;
  /** Buttons that settle it. */
  children: ReactNode;
}

/** For the `banner` of an EditorShell: something about the open document that needs an answer. */
export function EditorBanner({ text, children }: EditorBannerProps) {
  return (
    <div className={styles.banner} data-status="warning" role="alert">
      <TriangleAlert className={styles.icon} aria-hidden="true" />
      <p className={styles.text}>{text}</p>
      <div className={styles.actions}>{children}</div>
    </div>
  );
}
