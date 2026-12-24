'use client';

import { useLocale, useTranslations } from 'next-intl';

import { formatLocalizedDateTime } from '@/i18n/locales';
import type { StoredDocumentRecord } from '@/lib/workspace-store';

import { relativeDate } from '../lib/relative-date';
import styles from './document-parts.module.css';

/** Type, who can see it, and when it last changed. */
export function DocumentMeta({ doc, now }: { doc: StoredDocumentRecord; now: Date }) {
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
    </p>
  );
}
