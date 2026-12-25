'use client';

import { useTranslations } from 'next-intl';

import type { ReferenceEntry } from '@/contracts/cv.contract';

import { FormField } from './form-field';
import { FormGrid, wideField } from './form-grid';
import type { EntryFormProps } from './form-types';

export function ReferencesForm({ builder, entryId }: EntryFormProps) {
  const t = useTranslations('workbench.references');
  const entry = builder.cv.content.references?.find(({ id }) => id === entryId);
  if (!entry) return null;
  const update = (updates: Partial<ReferenceEntry>) => builder.updateReference(entryId, updates);

  return (
    <FormGrid>
      <FormField
        className={wideField}
        // Somebody else's details: the browser must not offer the user's own.
        autoComplete="off"
        label={t('name')}
        placeholder={t('namePlaceholder')}
        value={entry.name}
        onChange={(name) => update({ name })}
      />
      <FormField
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
        type="email"
        autoComplete="off"
        label={t('email')}
        placeholder={t('emailPlaceholder')}
        value={entry.email ?? ''}
        onChange={(email) => update({ email })}
      />
      <FormField
        type="tel"
        autoComplete="off"
        label={t('phone')}
        placeholder={t('phonePlaceholder')}
        value={entry.phone ?? ''}
        onChange={(phone) => update({ phone })}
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
