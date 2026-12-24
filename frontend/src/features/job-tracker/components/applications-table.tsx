'use client';

import { ChevronDown, Pencil, Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { Chip } from '@/components/chip';
import { IconButton } from '@/components/icon-button';
import { MenuButton } from '@/components/menu';
import { DelayedSkeletonContainer, Skeleton } from '@/components/skeleton';
import type { JobApplication, JobStatus } from '@/contracts/job-tracker.contract';
import { jobStageStatus } from '@/lib/status-role';

import { useStageLabels } from '../hooks/use-stage-labels';
import { isJobStage, JOB_STAGES } from '../lib/board';
import styles from './applications-table.module.css';

export interface ApplicationsTableProps {
  items: JobApplication[];
  isLoading: boolean;
  selectedId: string | null;
  onOpen: (id: string) => void;
  onMove: (application: JobApplication, stage: JobStatus) => void;
  onEdit: (application: JobApplication) => void;
  onDelete: (application: JobApplication) => void;
}

export function ApplicationsTable({
  items,
  isLoading,
  selectedId,
  onOpen,
  onMove,
  onEdit,
  onDelete,
}: ApplicationsTableProps) {
  const t = useTranslations('workspace.applications');
  const stageLabels = useStageLabels();

  if (isLoading) {
    return (
      <DelayedSkeletonContainer ariaLabel={t('loadingApps')} className={styles.skeleton}>
        {Array.from({ length: 5 }, (_, i) => (
          <Skeleton key={i} height={56} radius={12} />
        ))}
      </DelayedSkeletonContainer>
    );
  }

  return (
    // Scrolls sideways where the columns do not fit.
    <div className={styles.scroll}>
      <table className={styles.table}>
        <thead>
          <tr>
            <th scope="col">{t('thCompany')}</th>
            <th scope="col">{t('thPosition')}</th>
            <th scope="col">{t('thStage')}</th>
            <th scope="col">{t('thSalary')}</th>
            <th scope="col">{t('thNotes')}</th>
            <th scope="col">{t('thActions')}</th>
          </tr>
        </thead>
        <tbody>
          {items.map((application) => {
            const { id, company, position, status, salaryRange, notes } = application;
            const stageName = t('stageOf', { company, stage: stageLabels[status] });
            return (
              <tr key={id} data-selected={id === selectedId || undefined}>
                <th scope="row">
                  <button
                    type="button"
                    className={styles.company}
                    data-open-application={id}
                    aria-current={id === selectedId ? 'true' : undefined}
                    onClick={() => onOpen(id)}
                  >
                    {company}
                  </button>
                </th>
                <td>{position}</td>
                <td>
                  <MenuButton
                    aria-label={stageName}
                    trigger={
                      <Chip status={jobStageStatus(status)} aria-label={stageName}>
                        <span className={styles.stage}>
                          {stageLabels[status]}
                          <ChevronDown aria-hidden="true" />
                        </span>
                      </Chip>
                    }
                    items={[
                      {
                        kind: 'radio-group',
                        id: 'stage',
                        label: t('thStage'),
                        value: status,
                        options: JOB_STAGES.map((stage) => ({ id: stage, label: stageLabels[stage] })),
                        onChange: (stage) => {
                          if (isJobStage(stage)) onMove(application, stage);
                        },
                      },
                    ]}
                  />
                </td>
                <td>{salaryRange || '—'}</td>
                <td>
                  <span className={styles.notes} title={notes || undefined}>
                    {notes || '—'}
                  </span>
                </td>
                <td>
                  <span className={styles.actions}>
                    <IconButton size="s" aria-label={t('editOf', { company })} onPress={() => onEdit(application)}>
                      <Pencil />
                    </IconButton>
                    <IconButton size="s" aria-label={t('deleteOf', { company })} onPress={() => onDelete(application)}>
                      <Trash2 />
                    </IconButton>
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
