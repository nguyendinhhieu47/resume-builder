'use client';

import { useTranslations } from 'next-intl';

import type { VolunteerEntry } from '@/contracts/cv.contract';

import { BulletEditor } from './bullet-editor';
import { DateRangeFields } from './date-range-fields';
import { FormField } from './form-field';
import { FormGrid, wideField } from './form-grid';
import type { EntryFormProps } from './form-types';

export function VolunteerForm({ builder, entryId }: EntryFormProps) {
  const t = useTranslations('workbench.volunteer');
  const tExperience = useTranslations('workbench.experience');
  const entry = builder.cv.content.volunteer?.find(({ id }) => id === entryId);
  if (!entry) return null;
  const update = (updates: Partial<VolunteerEntry>) => builder.updateVolunteer(entryId, updates);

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
          label={t('organization')}
          placeholder={t('organizationPlaceholder')}
          value={entry.organization}
          onChange={(organization) => update({ organization })}
        />
        <FormField
          label={t('location')}
          placeholder={t('locationPlaceholder')}
          value={entry.location ?? ''}
          onChange={(location) => update({ location })}
        />
        <FormField
          className={wideField}
          type="url"
          label={t('url')}
          placeholder={t('urlPlaceholder')}
          value={entry.url ?? ''}
          onChange={(url) => update({ url })}
        />
        <DateRangeFields
          dates={entry}
          onChange={update}
          startLabel={t('startDate')}
          startPlaceholder={t('startDatePlaceholder')}
          endLabel={t('endDate')}
          endPlaceholder={t('endDatePlaceholder')}
          presentLabel={tExperience('present')}
        />
      </FormGrid>
      <BulletEditor
        title={t('highlights')}
        hint={tExperience('bulletHint')}
        bullets={entry.highlights ?? []}
        placeholder={t('highlightPlaceholder')}
        addLabel={t('addHighlight')}
        hasAdvice
        onChange={(highlights) => update({ highlights })}
        onReorder={(from, to) => builder.reorderEntryHighlights('volunteer', entryId, from, to)}
      />
    </>
  );
}
