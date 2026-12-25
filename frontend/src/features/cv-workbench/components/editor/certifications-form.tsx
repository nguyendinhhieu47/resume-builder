'use client';

import { useTranslations } from 'next-intl';

import type { CertificationEntry } from '@/contracts/cv.contract';

import { FormField } from './form-field';
import { FormGrid, wideField } from './form-grid';
import type { EntryFormProps } from './form-types';

export function CertificationsForm({ builder, entryId }: EntryFormProps) {
  const t = useTranslations('workbench.certifications');
  const entry = builder.cv.content.certifications?.find(({ id }) => id === entryId);
  if (!entry) return null;
  const update = (updates: Partial<CertificationEntry>) => builder.updateCertification(entryId, updates);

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
        label={t('issuer')}
        placeholder={t('issuerPlaceholder')}
        value={entry.issuer}
        onChange={(issuer) => update({ issuer })}
      />
      <FormField
        label={t('date')}
        placeholder={t('datePlaceholder')}
        value={entry.date ?? ''}
        onChange={(date) => update({ date })}
      />
      <FormField
        className={wideField}
        label={t('url')}
        placeholder={t('urlPlaceholder')}
        value={entry.url ?? ''}
        onChange={(url) => update({ url })}
      />
      <FormField
        className={wideField}
        label={t('description')}
        placeholder={t('descriptionPlaceholder')}
        value={entry.description ?? ''}
        onChange={(description) => update({ description })}
      />
    </FormGrid>
  );
}
