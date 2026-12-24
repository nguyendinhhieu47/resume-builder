'use client';

import { Check, Mail, Wrench } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { Badge } from '@/components/badge';

import type { DocumentStatus } from '../lib/document-status';
import styles from './document-parts.module.css';

/** The status in words, with an icon: the colour of a card never speaks alone. */
export function DocumentBadge({ status }: { status: DocumentStatus }) {
  const t = useTranslations('workspace.dashboard');

  if (status.kind === 'letter') {
    return (
      <Badge status={status.role} className={styles.badge}>
        <Mail aria-hidden="true" />
        {t('badgeLetter')}
      </Badge>
    );
  }
  if (status.kind === 'unscored') {
    return (
      <Badge status={status.role} className={styles.badge}>
        {t('badgeUnscored')}
      </Badge>
    );
  }
  return (
    <Badge status={status.role} className={styles.badge}>
      {status.kind === 'ready' ? <Check aria-hidden="true" /> : <Wrench aria-hidden="true" />}
      {t('atsLabel', { score: status.score })}
    </Badge>
  );
}
