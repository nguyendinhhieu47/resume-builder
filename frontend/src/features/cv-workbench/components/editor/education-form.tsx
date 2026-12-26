'use client';

import { useTranslations } from 'next-intl';

import type { EducationEntry } from '@/contracts/cv.contract';

import { BulletEditor } from './bullet-editor';
import { DateRangeFields } from './date-range-fields';
import { FormField } from './form-field';
import { FormGrid, wideField } from './form-grid';
import type { EntryFormProps } from './form-types';

export function EducationForm({ builder, entryId }: EntryFormProps) {
  const t = useTranslations('workbench.education');
  const entry = builder.cv.content.education.find(({ id }) => id === entryId);
  if (!entry) return null;
  const update = (updates: Partial<EducationEntry>) => builder.updateEducation(entryId, updates);

  return (
    <>
      <FormGrid>
        <FormField
          className={wideField}
          label={t('degree')}
          placeholder={t('degreePlaceholder')}
          value={entry.degree}
          onChange={(degree) => update({ degree })}
        />
        <FormField
          className={wideField}
          label={t('institution')}
          placeholder={t('institutionPlaceholder')}
          value={entry.institution}
          onChange={(institution) => update({ institution })}
        />
        <FormField
          label={t('field')}
          placeholder={t('fieldPlaceholder')}
          value={entry.field}
          onChange={(field) => update({ field })}
        />
        <FormField
          label={t('gpa')}
          placeholder={t('gpaPlaceholder')}
          value={entry.gpa ?? ''}
          onChange={(gpa) => update({ gpa })}
        />
        <DateRangeFields
          dates={entry}
          onChange={update}
          startLabel={t('startDate')}
          startPlaceholder={t('startDatePlaceholder')}
          endLabel={t('endDate')}
          endPlaceholder={t('endDatePlaceholder')}
        />
      </FormGrid>
      <BulletEditor
        title={t('highlightsLabel')}
        bullets={entry.highlights ?? []}
        placeholder={t('highlightPlaceholder')}
        addLabel={t('addHighlight')}
        lintField="educationBullet"
        onChange={(highlights) => update({ highlights })}
        onReorder={(from, to) => builder.reorderEntryHighlights('education', entryId, from, to)}
      />
    </>
  );
}
