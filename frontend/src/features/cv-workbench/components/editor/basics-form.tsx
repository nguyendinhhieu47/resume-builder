/**
 * @file basics-form.tsx
 * @description Unified Form editor for Personal Details, Primary Website/Portfolio, and Summary.
 * Social/professional networks (LinkedIn, Behance, Google Scholar, GitHub, etc.) live cleanly in `ProfilesForm`.
 */

'use client';

import React from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { InfoTooltip } from '@/components';
import { getIndustryCopy } from '@/lib/resume-presets';
import type { UseCvBuilderReturn } from '../../hooks/use-cv-builder';
import styles from './editor.module.css';

interface BasicsFormProps {
  builder: UseCvBuilderReturn;
  embedded?: boolean;
}

export function BasicsForm({ builder, embedded = false }: BasicsFormProps) {
  const { cv, updatePersonalInfo, updateSummary } = builder;
  const locale = useLocale();
  const t = useTranslations('workbench.basics');
  const tSections = useTranslations('workbench.sections');

  const industryCopy = getIndustryCopy(cv.designConfig?.industry, locale);
  const info = cv.content.personalInfo;
  const summary = info.summary ?? '';
  const wordCount = summary.trim() ? summary.trim().split(/\s+/).length : 0;
  const objective = info.objective ?? '';
  const objectiveWordCount = objective.trim() ? objective.trim().split(/\s+/).length : 0;

  const content = (
    <div className={styles.formGrid}>
      <div className={styles.fieldGroup}>
        <label className={styles.label}>{t('fullName')}</label>
        <input
          type="text"
          className={styles.input}
          value={info.fullName}
          onChange={(e) => updatePersonalInfo('fullName', e.target.value)}
          placeholder={t('fullNamePlaceholder')}
        />
      </div>

      <div className={styles.fieldGroup}>
        <label className={styles.label}>{t('headline')}</label>
        <input
          type="text"
          className={styles.input}
          value={info.title}
          onChange={(e) => updatePersonalInfo('title', e.target.value)}
          placeholder={industryCopy.headlinePlaceholder}
        />
      </div>

      <div className={styles.fieldGroup}>
        <label className={styles.label}>{t('email')}</label>
        <input
          type="email"
          className={styles.input}
          value={info.email}
          onChange={(e) => updatePersonalInfo('email', e.target.value)}
          placeholder={t('emailPlaceholder')}
        />
      </div>

      <div className={styles.fieldGroup}>
        <label className={styles.label}>{t('phone')}</label>
        <input
          type="tel"
          className={styles.input}
          value={info.phone ?? ''}
          onChange={(e) => updatePersonalInfo('phone', e.target.value)}
          placeholder={t('phonePlaceholder')}
        />
      </div>

      <div className={styles.fieldGroup}>
        <label className={styles.label}>{t('location')}</label>
        <input
          type="text"
          className={styles.input}
          value={info.location ?? ''}
          onChange={(e) => updatePersonalInfo('location', e.target.value)}
          placeholder={t('locationPlaceholder')}
        />
      </div>

      <div className={styles.fieldGroup}>
        <label className={styles.label}>{t('website')}</label>
        <input
          type="url"
          className={styles.input}
          value={info.website ?? ''}
          onChange={(e) => updatePersonalInfo('website', e.target.value)}
          placeholder={t('websitePlaceholder')}
        />
      </div>

      {/* Professional Summary Field */}
      <div className={`${styles.fieldGroup} ${styles.fullWidth}`} style={{ marginTop: 'var(--p-sp-8)' }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: '2px',
          }}
        >
          <label className={styles.label}>{t('summary')}</label>
          <span
            style={{
              fontFamily: 'var(--p-font-mono)',
              fontSize: '11px',
              color:
                wordCount >= 30 && wordCount <= 75
                  ? 'var(--p-status-nominal)'
                  : 'var(--text-tertiary)',
            }}
          >
            {t('wordCount', { count: wordCount })}
          </span>
        </div>
        <textarea
          className={styles.textarea}
          rows={5}
          value={summary}
          onChange={(e) => updateSummary(e.target.value)}
          placeholder={industryCopy.summaryPlaceholder}
        />
      </div>

      {/* Career Objective Field */}
      <div className={`${styles.fieldGroup} ${styles.fullWidth}`} style={{ marginTop: 'var(--p-sp-4)' }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: '2px',
          }}
        >
          <label className={styles.label}>{t('objective')}</label>
          {objectiveWordCount > 0 ? (
            <span
              style={{
                fontFamily: 'var(--p-font-mono)',
                fontSize: '11px',
                color: 'var(--text-tertiary)',
              }}
            >
              {t('wordCount', { count: objectiveWordCount })}
            </span>
          ) : null}
        </div>
        <textarea
          className={styles.textarea}
          rows={3}
          value={objective}
          onChange={(e) => updatePersonalInfo('objective', e.target.value)}
          placeholder={t('objectivePlaceholder')}
        />
      </div>
    </div>
  );

  if (embedded) {
    return content;
  }

  return (
    <div className={styles.editorContainer}>
      <div className={styles.sectionHeader}>
        <div>
          <h3 className={styles.sectionTitle}>{tSections('basics')}</h3>
          <p className={styles.sectionDesc}>{tSections('basicsDesc')}</p>
        </div>
        <InfoTooltip
          icon="lightbulb"
          title={t('atsTipTitle')}
          content={industryCopy.atsTipBody}
          align="right"
        />
      </div>
      {content}
    </div>
  );
}
