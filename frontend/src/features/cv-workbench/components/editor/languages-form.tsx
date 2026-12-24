/**
 * @file languages-form.tsx
 * @description Form editor for spoken & written languages (Native, Fluent, IELTS, JLPT, CEFR, etc.).
 */

'use client';

import React from 'react';
import { Plus, Trash2, Eye, EyeOff, Languages } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { LanguageEntry } from '@/contracts/cv.contract';
import type { UseCvBuilderReturn } from '../../hooks/use-cv-builder';
import styles from './editor-forms.module.css';

interface LanguagesFormProps {
  builder: UseCvBuilderReturn;
  embedded?: boolean;
  /** When set, render only this entry (drill-down detail view). */
  entryId?: string;
}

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

export function LanguagesForm({ builder, embedded = false, entryId }: LanguagesFormProps) {
  const { cv, addLanguage, updateLanguage, removeLanguage, toggleLanguageVisibility } = builder;
  const t = useTranslations('workbench.languages');
  const tExp = useTranslations('workbench.experience');
  const languages = cv.content.languages || [];

  const fluencyOptions: Array<{ value: LanguageEntry['fluency']; label: string }> = [
    { value: 'native', label: t('fluencyNative') },
    { value: 'fluent', label: t('fluencyFluent') },
    { value: 'professional', label: t('fluencyProfessional') },
    { value: 'intermediate', label: t('fluencyIntermediate') },
    { value: 'elementary', label: t('fluencyElementary') },
  ];

  const content = (
    <>
      {!embedded && (
        <div className={styles.sectionHeader}>
          <div>
            <h3 className={styles.sectionTitle}>{t('sectionTitle')}</h3>
            <p className={styles.sectionDesc}>{t('sectionDesc')}</p>
          </div>
          <button type="button" className="btn btn--secondary" onClick={addLanguage}>
            <Plus size={14} /> {t('addLanguage')}
          </button>
        </div>
      )}

      {languages.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '24px 0', color: 'var(--text-tertiary)' }}>
          <p>{t('emptyLanguages')}</p>
          <button type="button" className="btn btn--primary" onClick={addLanguage}>
            <Plus size={14} /> {t('addFirstLanguage')}
          </button>
        </div>
      ) : null}

      {languages.map((item, idx) => {
        if (entryId && item.id !== entryId) return null;
        const isHidden = Boolean(item.hidden);

        return (
          <div
            key={item.id}
            className={`${styles.entryCard} ${isHidden ? styles.entryCardHidden : ''}`}
          >
            <div className={styles.entryTopBar}>
              <div className={styles.entryHeading}>
                <span>#{idx + 1}</span>
                <Languages size={14} style={{ color: 'var(--text-accent)' }} />
                <span>{item.language || t('languageDefault')}</span>
                {item.certification ? (
                  <>
                    <span style={{ color: 'var(--text-tertiary)' }}>·</span>
                    <span style={{ color: 'var(--text-secondary)' }}>{item.certification}</span>
                  </>
                ) : null}
                {isHidden ? (
                  <span className="badge badge--neutral" style={{ fontSize: '10px' }}>
                    {tExp('hiddenBadge')}
                  </span>
                ) : null}
              </div>

              <div className={styles.entryActions}>
                <button
                  type="button"
                  className={styles.iconBtn}
                  onClick={() => toggleLanguageVisibility(item.id)}
                  title={isHidden ? tExp('includePdf') : tExp('hidePdf')}
                >
                  {isHidden ? <EyeOff size={14} /> : <Eye size={14} />}
                </button>
                <button
                  type="button"
                  className={`${styles.iconBtn} ${styles.iconBtnDanger}`}
                  onClick={() => removeLanguage(item.id)}
                  title={tExp('deleteEntry')}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </div>

            <div className={styles.formGrid}>
              <div className={styles.fieldGroup}>
                <label className={styles.label}>{t('language')}</label>
                <input
                  type="text"
                  className={styles.input}
                  list={`langs-list-${item.id}`}
                  value={item.language}
                  onChange={(e) => updateLanguage(item.id, { language: e.target.value })}
                  placeholder={t('languagePlaceholder')}
                />
                <datalist id={`langs-list-${item.id}`}>
                  {COMMON_LANGUAGES.map((lang) => (
                    <option key={lang} value={lang} />
                  ))}
                </datalist>
              </div>

              <div className={styles.fieldGroup}>
                <label className={styles.label}>{t('fluency')}</label>
                <select
                  className={styles.input}
                  value={item.fluency}
                  onChange={(e) =>
                    updateLanguage(item.id, {
                      fluency: e.target.value as LanguageEntry['fluency'],
                    })
                  }
                >
                  {fluencyOptions.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className={`${styles.fieldGroup} ${styles.fullWidth}`}>
                <label className={styles.label}>{t('certification')}</label>
                <input
                  type="text"
                  className={styles.input}
                  value={item.certification || ''}
                  onChange={(e) => updateLanguage(item.id, { certification: e.target.value })}
                  placeholder={t('certificationPlaceholder')}
                />
              </div>
            </div>
          </div>
        );
      })}

      {languages.length > 0 && (
        <button
          type="button"
          className="btn btn--secondary"
          onClick={addLanguage}
          style={{ width: '100%', marginTop: '12px' }}
        >
          <Plus size={14} /> {t('addAnotherLanguage')}
        </button>
      )}
    </>
  );

  return <div className={embedded ? styles.embeddedForm : styles.formContainer}>{content}</div>;
}
