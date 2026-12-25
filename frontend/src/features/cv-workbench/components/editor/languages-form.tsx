'use client';

import { useMemo } from 'react';
import { useTranslations } from 'next-intl';

import type { SelectItem } from '@/components/select';
import type { LanguageEntry } from '@/contracts/cv.contract';

import { FormField, FormSelect } from './form-field';
import { FormGrid, wideField } from './form-grid';
import type { EntryFormProps } from './form-types';

const COMMON_LANGUAGES = [
  'English',
  'Vietnamese',
  'Japanese',
  'Chinese (Mandarin)',
  'Korean',
  'French',
  'German',
  'Spanish',
];

export function LanguagesForm({ builder, entryId }: EntryFormProps) {
  const t = useTranslations('workbench.languages');
  const levels = useMemo<Array<SelectItem<LanguageEntry['fluency']>>>(
    () => [
      { id: 'native', label: t('fluencyNative') },
      { id: 'fluent', label: t('fluencyFluent') },
      { id: 'professional', label: t('fluencyProfessional') },
      { id: 'intermediate', label: t('fluencyIntermediate') },
      { id: 'elementary', label: t('fluencyElementary') },
    ],
    [t],
  );
  const entry = builder.cv.content.languages?.find(({ id }) => id === entryId);
  if (!entry) return null;
  const update = (updates: Partial<LanguageEntry>) => builder.updateLanguage(entryId, updates);

  return (
    <FormGrid>
      <FormField
        className={wideField}
        label={t('language')}
        placeholder={t('languagePlaceholder')}
        suggestions={COMMON_LANGUAGES}
        value={entry.language}
        onChange={(language) => update({ language })}
      />
      <FormSelect
        className={wideField}
        label={t('fluency')}
        placeholder={t('fluency')}
        items={levels}
        selectedKey={entry.fluency}
        onSelectionChange={(fluency) => update({ fluency })}
      />
      <FormField
        className={wideField}
        label={t('certification')}
        placeholder={t('certificationPlaceholder')}
        value={entry.certification ?? ''}
        onChange={(certification) => update({ certification })}
      />
    </FormGrid>
  );
}
