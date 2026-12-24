'use client';

import { useTranslations } from 'next-intl';

import { Checkbox } from '@/components/checkbox';
import { TextField } from '@/components/text-field';

import type { UseCvBuilderReturn } from '../../hooks/use-cv-builder';
import styles from './pdf-composite-popover.module.css';

interface DatePatch {
  startDate?: string;
  endDate?: string | null;
  isCurrentRole?: boolean;
}

interface DateFieldsProps {
  value: { startDate: string; endDate?: string | null; isCurrentRole?: boolean };
  /** Left out for an entry that cannot be marked as going on. */
  currentLabel?: string;
  onChange: (patch: DatePatch) => void;
}

/** Start and end of an entry. One that goes on has no end. */
export function DateFields({ value, currentLabel, onChange }: DateFieldsProps) {
  const t = useTranslations('workbench.canvas');
  const isCurrent = currentLabel !== undefined && Boolean(value.isCurrentRole);
  const endPlaceholder = currentLabel === undefined ? `YYYY-MM / ${t('presentPlaceholder')}` : 'YYYY-MM';
  return (
    <>
      <div className={styles.pair}>
        <TextField
          label={t('startDate')}
          placeholder="YYYY-MM"
          value={value.startDate}
          onChange={(startDate) => onChange({ startDate })}
        />
        <TextField
          label={t('endDate')}
          placeholder={endPlaceholder}
          isDisabled={isCurrent}
          value={isCurrent ? t('presentPlaceholder') : (value.endDate ?? '')}
          onChange={(endDate) => onChange({ endDate: endDate || null })}
        />
      </div>
      {currentLabel === undefined ? null : (
        <Checkbox isSelected={isCurrent} onChange={(isCurrentRole) => onChange({ isCurrentRole })}>
          {currentLabel}
        </Checkbox>
      )}
    </>
  );
}

interface EntryDatesProps {
  builder: UseCvBuilderReturn;
  sectionId: string;
  itemId: string;
}

export function EntryDates({ builder, sectionId, itemId }: EntryDatesProps) {
  const t = useTranslations('workbench.canvas');
  const { experience, education, volunteer = [] } = builder.cv.content;

  if (sectionId === 'experience') {
    const job = experience.find((entry) => entry.id === itemId);
    return job ? (
      <DateFields
        value={job}
        currentLabel={t('currentlyWorkHere')}
        onChange={(patch) => builder.updateExperience(itemId, patch)}
      />
    ) : null;
  }
  if (sectionId === 'volunteer') {
    const role = volunteer.find((entry) => entry.id === itemId);
    return role ? (
      <DateFields
        value={role}
        currentLabel={t('currentlyActive')}
        onChange={(patch) => builder.updateVolunteer(itemId, patch)}
      />
    ) : null;
  }
  if (sectionId === 'education') {
    const school = education.find((entry) => entry.id === itemId);
    return school ? (
      <DateFields value={school} onChange={(patch) => builder.updateEducation(itemId, patch)} />
    ) : null;
  }
  return null;
}
