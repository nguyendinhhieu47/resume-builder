'use client';

import { HardDrive } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';

import { Badge } from '@/components/badge';
import { formatLocalizedDateTime } from '@/i18n/locales';
import { cx } from '@/lib/cx';
import { relativeDate } from '@/lib/relative-date';
import type { StoredDocumentRecord } from '@/lib/workspace-store';
import { workPlace } from '@/lib/workspace/tab-only';

import styles from './document-parts.module.css';

interface DocumentMetaProps {
  doc: StoredDocumentRecord;
  now: Date;
  isOnlyHere: boolean;
}

/** Type, who can see it, when it last changed, and whether it is on this device only. */
export function DocumentMeta({ doc, now, isOnlyHere }: DocumentMetaProps) {
  const t = useTranslations('workspace.dashboard');
  const locale = useLocale();

  const type = doc.docType === 'cover_letter' ? t('badgeCoverLetter') : t('badgeResume');
  const publicLabel = doc.hasSharePassword ? t('badgePublicLocked') : t('badgePublic');
  const date = relativeDate(doc.updatedAt, locale, now);

  return (
    <p className={styles.meta}>
      <span>
        {type} · {doc.isPublic ? publicLabel : t('badgeDraft')}
      </span>
      <time dateTime={doc.updatedAt} title={formatLocalizedDateTime(doc.updatedAt, locale)}>
        {date === null ? t('updatedNow') : t('updatedAt', { date })}
      </time>
      {isOnlyHere ? (
        <Badge status="warning" className={cx(styles.badge, styles.onlyHere)}>
          <HardDrive aria-hidden="true" />
          {t('onlyHere', { place: workPlace() })}
        </Badge>
      ) : null}
    </p>
  );
}
