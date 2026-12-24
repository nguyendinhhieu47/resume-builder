'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

import { Button } from '@/components/button';
import { Dialog } from '@/components/dialog';

import type { ImportReport } from '../hooks/use-csv-import';
import { MAX_NAME, MAX_SALARY } from '../lib/form-values';
import { rowRanges, type SkippedRow } from '../lib/import-rows';
import styles from './import-report-dialog.module.css';

/** Which rows of a CSV file were not added, and why. */
export function ImportReportDialog({ report, onClose }: { report: ImportReport | null; onClose: () => void }) {
  const t = useTranslations('workspace.applications');
  // Kept while the dialog fades out.
  const [shown, setShown] = useState(report);
  if (report && report !== shown) setShown(report);

  const reasons: Record<SkippedRow['reason'], string> = {
    notReached: t('csvNotReached'),
    duplicate: t('csvDuplicate'),
    missing: t('csvMissing'),
    companyTooLong: t('csvCompanyTooLong', { max: MAX_NAME }),
    positionTooLong: t('csvPositionTooLong', { max: MAX_NAME }),
    salaryTooLong: t('csvSalaryTooLong', { max: MAX_SALARY }),
    refused: t('csvRefused'),
  };
  const groups = (Object.keys(reasons) as Array<SkippedRow['reason']>)
    .map((reason) => ({
      reason,
      rows: (shown?.skipped ?? []).filter((item) => item.reason === reason).map((item) => item.row),
    }))
    .filter(({ rows }) => rows.length > 0);

  return (
    <Dialog
      title={shown?.added ? t('csvAdded', { count: shown.added }) : t('csvNothingAdded')}
      isOpen={report !== null}
      onOpenChange={(isOpen) => {
        if (!isOpen) onClose();
      }}
      closeLabel={t('close')}
      actions={<Button onPress={onClose}>{t('close')}</Button>}
    >
      <div className={styles.body}>
        {shown?.stopped ? <p>{shown.stopped}</p> : null}
        <p>{t('csvSkipped', { count: shown?.skipped.length ?? 0 })}</p>
        <ul className={styles.reasons}>
          {groups.map(({ reason, rows }) => (
            <li key={reason}>
              <span className={styles.reason}>{reasons[reason]}</span>
              <span>{t('csvRows', { rows: rowRanges(rows).join(', ') })}</span>
            </li>
          ))}
        </ul>
      </div>
    </Dialog>
  );
}
