'use client';

import { Banknote, Mail, Paperclip } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { Card } from '@/components/card';
import type { JobApplication } from '@/contracts/job-tracker.contract';
import { cx } from '@/lib/cx';
import { jobStageStatus } from '@/lib/status-role';

import styles from './application-card.module.css';
import { CompanyShape } from './company-shape';

export interface ApplicationCardProps {
  application: JobApplication;
  isSelected: boolean;
  onOpen: () => void;
}

/**
 * The whole card opens the details with a pointer; the company's button does it by keyboard. The
 * card is not itself a button because Firefox cannot drag what is pressed inside one.
 */
export function ApplicationCard({ application, isSelected, onOpen }: ApplicationCardProps) {
  const t = useTranslations('workspace.applications');
  const { id, company, position, status, salaryRange, resumeId, coverLetterId } = application;

  return (
    <div data-status={jobStageStatus(status)} className={styles.root}>
      <Card className={cx(styles.card, isSelected && styles.selected)} onClick={onOpen}>
        <div className={styles.header}>
          <CompanyShape application={application} size={40} />
          <div className={styles.names}>
            <button
              type="button"
              className={styles.company}
              data-open-application={id}
              aria-current={isSelected ? 'true' : undefined}
            >
              {company}
            </button>
            <p className={styles.position}>{position}</p>
          </div>
        </div>
        {salaryRange || resumeId || coverLetterId ? (
          <ul className={styles.meta}>
            {salaryRange ? (
              <li>
                <Banknote aria-hidden="true" />
                {salaryRange}
              </li>
            ) : null}
            {resumeId ? (
              <li>
                <Paperclip aria-hidden="true" />
                {t('cardResume')}
              </li>
            ) : null}
            {coverLetterId ? (
              <li>
                <Mail aria-hidden="true" />
                {t('cardCoverLetter')}
              </li>
            ) : null}
          </ul>
        ) : null}
      </Card>
    </div>
  );
}
