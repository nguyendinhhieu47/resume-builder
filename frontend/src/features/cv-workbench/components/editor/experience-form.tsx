'use client';

import { useTranslations } from 'next-intl';

import type { ExperienceEntry } from '@/contracts/cv.contract';

import { BulletEditor } from './bullet-editor';
import { DateRangeFields } from './date-range-fields';
import { FormField } from './form-field';
import { FormGrid, wideField } from './form-grid';
import type { EntryFormProps } from './form-types';

export function ExperienceForm({ builder, entryId }: EntryFormProps) {
  const t = useTranslations('workbench.experience');
  const entry = builder.cv.content.experience.find(({ id }) => id === entryId);
  if (!entry) return null;
  const update = (updates: Partial<ExperienceEntry>) => builder.updateExperience(entryId, updates);

  return (
    <>
      <FormGrid>
        <FormField
          className={wideField}
          label={t('position')}
          placeholder={t('positionPlaceholder')}
          value={entry.position}
          onChange={(position) => update({ position })}
        />
        <FormField
          label={t('company')}
          placeholder={t('companyPlaceholder')}
          value={entry.company}
          onChange={(company) => update({ company })}
        />
        <FormField
          label={t('location')}
          placeholder={t('locationPlaceholder')}
          value={entry.location ?? ''}
          onChange={(location) => update({ location })}
        />
        <DateRangeFields
          dates={entry}
          onChange={update}
          startLabel={t('startDate')}
          startPlaceholder={t('startDatePlaceholder')}
          endLabel={t('endDate')}
          endPlaceholder={t('endDatePlaceholder')}
          presentLabel={t('present')}
        />
      </FormGrid>
      <BulletEditor
        title={t('bulletPointsLabel')}
        hint={t('bulletHint')}
        bullets={entry.highlights}
        placeholder={t('bulletPlaceholder')}
        addLabel={t('addBullet')}
        hasAdvice
        onChange={(highlights) => update({ highlights })}
        onReorder={(from, to) => builder.reorderEntryHighlights('experience', entryId, from, to)}
      />
    </>
  );
}
