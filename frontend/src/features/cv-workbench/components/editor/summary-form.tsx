/**
 * @file summary-form.tsx
 * @description Form editor for Professional Narrative / Summary.
 */

'use client';

import React from 'react';
import { useTranslations } from 'next-intl';
import type { UseCvBuilderReturn } from '../../hooks/use-cv-builder';
import styles from './editor.module.css';

interface SummaryFormProps {
  builder: UseCvBuilderReturn;
}

export function SummaryForm({ builder }: SummaryFormProps) {
  const { cv, updateSummary } = builder;
  const t = useTranslations('workbench.basics');
  const tSections = useTranslations('workbench.sections');
  const summary = cv.content.personalInfo.summary ?? '';
  const wordCount = summary.trim() ? summary.trim().split(/\s+/).length : 0;

  return (
    <div className={styles.editorContainer}>
      <div className={styles.sectionHeader}>
        <div>
          <h3 className={styles.sectionTitle}>{t('summary')}</h3>
          <p className={styles.sectionDesc}>
            {tSections('basicsDesc')}
          </p>
        </div>
        <span
          style={{
            fontFamily: 'var(--p-font-mono)',
            fontSize: '11px',
            color: wordCount >= 30 && wordCount <= 75 ? 'var(--p-status-nominal)' : 'var(--text-tertiary)',
          }}
        >
          {t('wordCount', { count: wordCount })}
        </span>
      </div>

      <div className={styles.fieldGroup}>
        <label className={styles.label}>{t('summary')}</label>
        <textarea
          className={styles.textarea}
          rows={6}
          value={summary}
          onChange={(e) => updateSummary(e.target.value)}
          placeholder={t('summaryPlaceholder')}
        />
      </div>

      <div
        style={{
          marginTop: 'var(--p-sp-16)',
          padding: 'var(--p-sp-12)',
          backgroundColor: 'var(--bg-sunken)',
          border: '1px solid var(--border-secondary)',
          borderRadius: 'var(--p-radius)',
          fontSize: 'var(--p-fs-xs)',
          lineHeight: 'var(--p-lh-normal)',
          color: 'var(--text-secondary)',
        }}
      >
        <div style={{ color: 'var(--signal-accent)', fontWeight: 700, marginBottom: '4px' }}>
          {t('atsTipTitle')}
        </div>
        {t('atsTipBody')}
      </div>
    </div>
  );
}
