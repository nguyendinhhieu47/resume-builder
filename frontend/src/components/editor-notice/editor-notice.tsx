import type { ReactNode } from 'react';

import styles from './editor-notice.module.css';

export interface EditorNoticeProps {
  title: ReactNode;
  text: ReactNode;
  /** The ways on: buttons and links, the main one first. */
  children: ReactNode;
}

/** Takes the place of an editor that has no document to edit. */
export function EditorNotice({ title, text, children }: EditorNoticeProps) {
  return (
    <div className={styles.notice}>
      <h1 className={styles.title}>{title}</h1>
      <p className={styles.text}>{text}</p>
      <div className={styles.actions}>{children}</div>
    </div>
  );
}
