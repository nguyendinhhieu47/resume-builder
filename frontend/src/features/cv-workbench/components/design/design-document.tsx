'use client';

import { useLocale, useTranslations } from 'next-intl';

import { SegmentedButton } from '@/components/segmented-button';
import { Select } from '@/components/select';
import { LOCALE_META, SUPPORTED_LOCALES, resolveDocumentLanguage, type DocumentLanguage } from '@/i18n/locales';

import { ownSectionTitles } from './design-changes';
import { DesignCard, DesignField, type DesignGroupProps } from './design-group';

/** The language and the paper of the sheet. */
export function DesignDocument({ design, apply }: DesignGroupProps) {
  const locale = useLocale();
  const t = useTranslations('workbench.design');
  const language = (design.documentLanguage ?? 'auto') as DocumentLanguage;
  const automatic = LOCALE_META[resolveDocumentLanguage('auto', locale)].nativeLabel;

  const chooseLanguage = (next: DocumentLanguage) => {
    // The cleaned headings are a new object, which would count as a change.
    if (next === language) return;
    apply({
      documentLanguage: next === 'auto' ? undefined : next,
      ...(design.sectionTitles ? { sectionTitles: ownSectionTitles(design.sectionTitles) } : {}),
    });
  };

  return (
    <DesignCard title={t('groups.document')}>
      <Select<DocumentLanguage>
        variant="outlined"
        label={t('documentLanguage')}
        placeholder={t('documentLanguage')}
        items={[
          { id: 'auto', label: t('documentLanguageAuto', { language: automatic }) },
          ...SUPPORTED_LOCALES.map((code) => ({ id: code, label: LOCALE_META[code].nativeLabel })),
        ]}
        selectedKey={language}
        onSelectionChange={chooseLanguage}
        supportingText={t('documentLanguageHint')}
      />
      <DesignField label={t('paperSize')}>
        <SegmentedButton<'a4' | 'letter'>
          aria-label={t('paperSize')}
          items={[
            { id: 'a4', label: t('paperA4') },
            { id: 'letter', label: t('paperLetter') },
          ]}
          selectedKeys={[design.paperSize ?? 'a4']}
          onSelectionChange={([paperSize]) => apply({ paperSize })}
        />
      </DesignField>
    </DesignCard>
  );
}
