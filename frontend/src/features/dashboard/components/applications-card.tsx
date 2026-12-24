'use client';

import { ArrowRight } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { CardLink } from '@/components/card-link';

import type { ApplicationsSummary } from '../lib/applications-summary';
import styles from './overview-cards.module.css';

/** Where the applications stand. The whole card opens the job tracker. */
export function ApplicationsCard({ summary }: { summary: ApplicationsSummary }) {
  const t = useTranslations('workspace.dashboard');
  const tWorkspace = useTranslations('common.workspace');
  const { total, interviewing, offers } = summary;

  const text = () => {
    if (interviewing > 0 && offers > 0) {
      return t.rich('appsBoth', {
        interviewing,
        offers,
        // The line breaks between the two, not inside one.
        part: (chunks) => <span className={styles.part}>{chunks}</span>,
      });
    }
    if (interviewing > 0) return t('appsInterviewing', { interviewing });
    return offers > 0 ? t('appsOffers', { offers }) : t('appsTotal', { total });
  };

  return (
    <CardLink href="/applications" status="progress" className={styles.applications}>
      <span className={styles.text}>
        <span className={styles.kicker}>{tWorkspace('jobTracker')}</span>
        <span className={styles.applicationsText}>{text()}</span>
      </span>
      <span className={styles.arrow} aria-hidden="true">
        <ArrowRight />
      </span>
    </CardLink>
  );
}
