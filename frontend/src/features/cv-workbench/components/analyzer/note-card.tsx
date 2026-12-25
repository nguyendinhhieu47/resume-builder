import type { ReactNode } from 'react';

import { Card } from '@/components/card';

import styles from './note-card.module.css';

interface NoteCardProps {
  icon: ReactNode;
  title: string;
  children: ReactNode;
}

/** A plain card with an icon: nothing is wrong, there is only something to say. */
export function NoteCard({ icon, title, children }: NoteCardProps) {
  return (
    <Card className={styles.card}>
      <span className={styles.icon} aria-hidden="true">
        {icon}
      </span>
      <div className={styles.body}>
        <h3 className={styles.title}>{title}</h3>
        {children}
      </div>
    </Card>
  );
}
