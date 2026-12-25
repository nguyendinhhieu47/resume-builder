'use client';

import { useTranslations } from 'next-intl';

import type { AwardEntry } from '@/contracts/cv.contract';

import { FormField } from './form-field';
import { FormGrid, wideField } from './form-grid';
import type { EntryFormProps } from './form-types';

export function AwardsForm({ builder, entryId }: EntryFormProps) {
  const t = useTranslations('workbench.awards');
  const entry = builder.cv.content.awards?.find(({ id }) => id === entryId);
  if (!entry) return null;
  const update = (updates: Partial<AwardEntry>) => builder.updateAward(entryId, updates);

  return (
    <FormGrid>
      <FormField
        className={wideField}
        label={t('title')}
        placeholder={t('titlePlaceholder')}
        value={entry.title}
        onChange={(title) => update({ title })}
      />
      <FormField
        label={t('awarder')}
        placeholder={t('awarderPlaceholder')}
        value={entry.awarder}
        onChange={(awarder) => update({ awarder })}
      />
      <FormField
        label={t('date')}
        placeholder={t('datePlaceholder')}
        value={entry.date ?? ''}
        onChange={(date) => update({ date })}
      />
      <FormField
        className={wideField}
        type="url"
        label={t('url')}
        placeholder={t('urlPlaceholder')}
        value={entry.url ?? ''}
        onChange={(url) => update({ url })}
      />
      <FormField
        className={wideField}
        multiline
        rows={2}
        label={t('summary')}
        placeholder={t('summaryPlaceholder')}
        value={entry.description ?? ''}
        onChange={(description) => update({ description })}
      />
    </FormGrid>
  );
}
