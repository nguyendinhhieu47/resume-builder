'use client';

import { useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';

import { Badge } from '@/components/badge';
import { Button } from '@/components/button';
import { Dialog } from '@/components/dialog';
import { Radio, RadioGroup } from '@/components/radio-group';
import { Select } from '@/components/select';
import type { IndustryPresetId } from '@/contracts/cv.contract';
import { LOCALE_META, SUPPORTED_LOCALES, resolveDocumentLanguage, type DocumentLanguage } from '@/i18n/locales';
import { getIndustryCopy } from '@/lib/resume-presets';
import type { NewResumeChoice, NewResumeStartMode } from '@/lib/workspace/create-resume';

import styles from './dialogs.module.css';

interface NewResumeModalProps {
  preselectedTemplateId: string | null;
  isCreating: boolean;
  onClose: () => void;
  /** Resolves to why nothing was created, or `null`. */
  onConfirm: (choice: NewResumeChoice) => Promise<string | null>;
}

const INDUSTRIES: IndustryPresetId[] = ['general', 'business', 'creative', 'tech', 'academic'];

export function NewResumeModal({ preselectedTemplateId, isCreating, onClose, onConfirm }: NewResumeModalProps) {
  const locale = useLocale();
  const t = useTranslations('workspace.dashboard');
  const [mode, setMode] = useState<NewResumeStartMode>('blank');
  const [industry, setIndustry] = useState<IndustryPresetId>('general');
  const [docLang, setDocLang] = useState<DocumentLanguage>('auto');
  const [error, setError] = useState<string | null>(null);

  const languages = [
    {
      id: 'auto' as DocumentLanguage,
      label: t('docLanguageAuto', { language: LOCALE_META[resolveDocumentLanguage('auto', locale)].nativeLabel }),
    },
    ...SUPPORTED_LOCALES.map((code) => ({ id: code as DocumentLanguage, label: LOCALE_META[code].nativeLabel })),
  ];

  const create = async () => {
    setError(null);
    setError(await onConfirm({ mode, industry, docLang, templateId: preselectedTemplateId ?? undefined }));
  };

  return (
    <Dialog
      isOpen
      // The editor is on its way: there is nothing to go back to.
      onOpenChange={(isOpen) => {
        if (!isOpen && !isCreating) onClose();
      }}
      isDismissable={!isCreating}
      isKeyboardDismissDisabled={isCreating}
      isCloseDisabled={isCreating}
      title={t('modalNewTitle')}
      closeLabel={t('close')}
      actions={
        <>
          <Button variant="text" isDisabled={isCreating} onPress={onClose}>
            {t('cancel')}
          </Button>
          <Button isLoading={isCreating} onPress={() => void create()}>
            {t('createAndOpen')}
          </Button>
        </>
      }
    >
      <div className={styles.fields}>
        {preselectedTemplateId ? (
          <div>
            <Badge>{t('templateChip', { templateId: preselectedTemplateId })}</Badge>
          </div>
        ) : null}
        <RadioGroup label={t('startModeLabel')} value={mode} onChange={(value) => setMode(value as NewResumeStartMode)}>
          <Radio value="blank" autoFocus>
            {t('startBlank')}
            <span className={styles.hint}>{t('startBlankHint')}</span>
          </Radio>
          <Radio value="sample">
            {t('startSample')}
            <span className={styles.hint}>{t('startSampleHint')}</span>
          </Radio>
        </RadioGroup>
        <Select
          label={t('docLanguageLabel')}
          placeholder={t('docLanguageLabel')}
          items={languages}
          selectedKey={docLang}
          onSelectionChange={setDocLang}
        />
        {mode === 'sample' ? (
          <Select
            label={t('industryLabel')}
            placeholder={t('industryLabel')}
            items={INDUSTRIES.map((id) => ({ id, label: getIndustryCopy(id, locale).label }))}
            selectedKey={industry}
            onSelectionChange={setIndustry}
          />
        ) : null}
        {error ? (
          <p role="alert" className={styles.error}>
            {error}
          </p>
        ) : null}
      </div>
    </Dialog>
  );
}
