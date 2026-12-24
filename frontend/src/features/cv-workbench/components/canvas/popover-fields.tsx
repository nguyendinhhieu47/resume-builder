'use client';

import { useTranslations } from 'next-intl';

import { Select } from '@/components/select';
import { TextField } from '@/components/text-field';

import type { UseCvBuilderReturn } from '../../hooks/use-cv-builder';
import styles from './pdf-composite-popover.module.css';

interface EntryFieldsProps {
  builder: UseCvBuilderReturn;
  itemId: string;
}

export function DegreeFields({ builder, itemId }: EntryFieldsProps) {
  const t = useTranslations('workbench.canvas');
  const school = builder.cv.content.education.find((entry) => entry.id === itemId);
  if (!school) return null;
  return (
    <div className={styles.pair}>
      <TextField
        label={t('degree')}
        value={school.degree}
        onChange={(degree) => builder.updateEducation(itemId, { degree })}
      />
      <TextField
        label={t('fieldOfStudy')}
        value={school.field}
        onChange={(field) => builder.updateEducation(itemId, { field })}
      />
    </div>
  );
}

export function LanguageFields({ builder, itemId }: EntryFieldsProps) {
  const t = useTranslations('workbench.canvas');
  const tLang = useTranslations('workbench.languages');
  const language = (builder.cv.content.languages ?? []).find((entry) => entry.id === itemId);
  if (!language) return null;
  return (
    <>
      <TextField
        label={t('language')}
        value={language.language}
        onChange={(name) => builder.updateLanguage(itemId, { language: name })}
      />
      <Select
        label={t('fluency')}
        placeholder={t('fluency')}
        selectedKey={language.fluency}
        onSelectionChange={(fluency) => builder.updateLanguage(itemId, { fluency })}
        items={[
          { id: 'native', label: tLang('fluencyNative') },
          { id: 'fluent', label: tLang('fluencyFluent') },
          { id: 'professional', label: tLang('fluencyProfessional') },
          { id: 'intermediate', label: tLang('fluencyIntermediate') },
          { id: 'elementary', label: tLang('fluencyElementary') },
        ]}
      />
      <TextField
        label={t('certification')}
        placeholder="IELTS 8.0"
        value={language.certification ?? ''}
        onChange={(certification) => builder.updateLanguage(itemId, { certification })}
      />
    </>
  );
}

export function RefereeRoleFields({ builder, itemId }: EntryFieldsProps) {
  const t = useTranslations('workbench.canvas');
  const referee = (builder.cv.content.references ?? []).find((entry) => entry.id === itemId);
  if (!referee) return null;
  return (
    <div className={styles.pair}>
      <TextField
        label={t('rolePosition')}
        value={referee.position}
        onChange={(position) => builder.updateReference(itemId, { position })}
      />
      <TextField
        label={t('company')}
        value={referee.company}
        onChange={(company) => builder.updateReference(itemId, { company })}
      />
    </div>
  );
}

export function RefereeContactFields({ builder, itemId }: EntryFieldsProps) {
  const t = useTranslations('workbench.canvas');
  const referee = (builder.cv.content.references ?? []).find((entry) => entry.id === itemId);
  if (!referee) return null;
  return (
    <div className={styles.pair}>
      <TextField
        label={t('email')}
        type="email"
        value={referee.email ?? ''}
        onChange={(email) => builder.updateReference(itemId, { email })}
      />
      <TextField
        label={t('phone')}
        type="tel"
        value={referee.phone ?? ''}
        onChange={(phone) => builder.updateReference(itemId, { phone })}
      />
    </div>
  );
}
