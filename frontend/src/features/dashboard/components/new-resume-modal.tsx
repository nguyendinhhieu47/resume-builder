'use client';

import React, { useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import type { IndustryPresetId } from '@/contracts/cv.contract';
import {
  LOCALE_META,
  SUPPORTED_LOCALES,
  resolveDocumentLanguage,
  type DocumentLanguage,
} from '@/i18n/locales';
import { getIndustryCopy } from '@/lib/resume-presets';
import { SAMPLE_ROLES, type SampleRoleId } from '@/lib/role-samples';
import styles from './dashboard-view.module.css';

/** `blank` starts from empty fields; `sample` pre-fills industry example content to edit. */
export type NewResumeStartMode = 'blank' | 'sample';

export interface NewResumeChoice {
  mode: NewResumeStartMode;
  industry: IndustryPresetId;
  docLang: DocumentLanguage;
  /** Set when the CV is started from a role sample (Vietnamese text). */
  sampleRole?: SampleRoleId;
}

interface NewResumeModalProps {
  preselectedTemplateId: string | null;
  onClose: () => void;
  onConfirm: (choice: NewResumeChoice) => void;
}

const INDUSTRIES: IndustryPresetId[] = ['general', 'business', 'creative', 'tech', 'academic'];

export function NewResumeModal({ preselectedTemplateId, onClose, onConfirm }: NewResumeModalProps) {
  const locale = useLocale();
  const t = useTranslations('workspace.dashboard');
  const [mode, setMode] = useState<NewResumeStartMode>('blank');
  const [industry, setIndustry] = useState<IndustryPresetId>('general');
  const [docLang, setDocLang] = useState<DocumentLanguage>('auto');
  const [sampleRole, setSampleRole] = useState<SampleRoleId>('sales');
  // Vietnamese documents start from a role sample instead of a generic industry.
  const showSampleRoles = resolveDocumentLanguage(docLang, locale) === 'vi';

  const startModes: { id: NewResumeStartMode; label: string; hint: string }[] = [
    { id: 'blank', label: t('startBlank'), hint: t('startBlankHint') },
    { id: 'sample', label: t('startSample'), hint: t('startSampleHint') },
  ];

  return (
    <div className={styles.modalBackdrop} onClick={onClose} role="dialog" aria-modal="true">
      <div
        className={`${styles.modalCard} ${styles.modalCardWide}`}
        onClick={(e) => e.stopPropagation()}
      >
        <h3 style={{ margin: 0 }}>{t('modalNewTitle')}</h3>
        {preselectedTemplateId ? (
          <div>
            <span className={styles.pillBadge}>
              {t('templateChip', { templateId: preselectedTemplateId })}
            </span>
          </div>
        ) : null}

        <div className={styles.modalSection}>
          <span className={styles.modalSectionLabel}>{t('startModeLabel')}</span>
          <div className={styles.industryGrid} role="radiogroup" aria-label={t('startModeLabel')}>
            {startModes.map((option) => (
              <button
                key={option.id}
                type="button"
                role="radio"
                aria-checked={mode === option.id}
                onClick={() => setMode(option.id)}
                className={`${styles.industryOption} ${mode === option.id ? styles.industryOptionActive : ''}`}
              >
                <span>{option.label}</span>
                <span className={styles.startModeHint}>{option.hint}</span>
              </button>
            ))}
          </div>
        </div>

        <div className={styles.modalSection}>
          <span className={styles.modalSectionLabel}>{t('docLanguageLabel')}</span>
          <div className={styles.langPillRow}>
            <button
              type="button"
              onClick={() => setDocLang('auto')}
              className={`${styles.langPill} ${docLang === 'auto' ? styles.langPillActive : ''}`}
            >
              Auto ({LOCALE_META[resolveDocumentLanguage('auto', locale)].nativeLabel})
            </button>
            {SUPPORTED_LOCALES.map((code) => (
              <button
                key={code}
                type="button"
                onClick={() => setDocLang(code)}
                className={`${styles.langPill} ${docLang === code ? styles.langPillActive : ''}`}
              >
                {LOCALE_META[code].nativeLabel}
              </button>
            ))}
          </div>
        </div>

        {mode === 'sample' && showSampleRoles ? (
          <div className={styles.modalSection}>
            <span className={styles.modalSectionLabel}>{t('sampleRoleLabel')}</span>
            <div className={styles.industryGrid} role="radiogroup" aria-label={t('sampleRoleLabel')}>
              {SAMPLE_ROLES.map((role) => (
                <button
                  key={role}
                  type="button"
                  role="radio"
                  aria-checked={sampleRole === role}
                  onClick={() => setSampleRole(role)}
                  className={`${styles.industryOption} ${sampleRole === role ? styles.industryOptionActive : ''}`}
                >
                  {t(`sampleRoles.${role}`)}
                </button>
              ))}
            </div>
          </div>
        ) : mode === 'sample' ? (
          <div className={styles.modalSection}>
            <span className={styles.modalSectionLabel}>{t('industryLabel')}</span>
            <div className={styles.industryGrid}>
              {INDUSTRIES.map((ind) => (
                <button
                  key={ind}
                  type="button"
                  onClick={() => setIndustry(ind)}
                  className={`${styles.industryOption} ${industry === ind ? styles.industryOptionActive : ''}`}
                >
                  {getIndustryCopy(ind, locale).label}
                </button>
              ))}
            </div>
          </div>
        ) : null}

        <div className={styles.modalFooter}>
          <button type="button" className="btn btn--secondary" onClick={onClose}>
            {t('cancel')}
          </button>
          <button
            type="button"
            className="btn btn--primary"
            onClick={() =>
              onConfirm({ mode, industry, docLang, ...(showSampleRoles ? { sampleRole } : {}) })
            }
          >
            {t('createAndOpen')}
          </button>
        </div>
      </div>
    </div>
  );
}
