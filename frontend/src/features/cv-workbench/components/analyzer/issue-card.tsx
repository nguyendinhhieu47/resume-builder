import type { ReactNode } from 'react';

import { Badge } from '@/components/badge';
import { Card } from '@/components/card';

import { LEVEL_ICON } from './score-level';
import styles from './issue-list.module.css';

interface IssueCardProps {
  level: 'warning' | 'attention';
  title: string;
  hint?: ReactNode;
  /** Who says so, when it is not the panel's own check. */
  source?: string;
  children?: ReactNode;
}

/** One thing worth fixing, with its fix. */
export function IssueCard({ level, title, hint, source, children }: IssueCardProps) {
  const Icon = LEVEL_ICON[level];
  return (
    <Card status={level} className={styles.issue}>
      <Icon className={styles.icon} aria-hidden="true" />
      <div className={styles.body}>
        {source ? (
          <Badge status={level} className={styles.source}>
            {source}
          </Badge>
        ) : null}
        <h3 className={styles.title}>{title}</h3>
        {hint ? <p>{hint}</p> : null}
        {children}
      </div>
    </Card>
  );
}
