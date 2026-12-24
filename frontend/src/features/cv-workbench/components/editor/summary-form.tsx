/**
 * @file summary-form.tsx
 * @description Form editor for Professional Narrative / Summary.
 */

'use client';

import React from 'react';
import { useTranslations } from 'next-intl';
import { InfoTooltip } from '@/components';
import type { UseCvBuilderReturn } from '../../hooks/use-cv-builder';
import styles from './editor-forms.module.css';

interface SummaryFormProps {
  builder: UseCvBuilderReturn;
}

export function SummaryForm({ builder }: SummaryFormProps) {
  const { cv, updateSummary, updatePersonalInfo } = builder;
  const t = useTranslations('workbench.basics');
  const tSections = useTranslations('workbench.sections');
  const summary = cv.content.personalInfo.summary ?? '';
  const wordCount = summary.trim() ? summary.trim().split(/\s+/).length : 0;
  const objective = cv.content.personalInfo.objective ?? '';

  return (
    <div className={styles.editorContainer}>
      <div className={styles.sectionHeader}>
        <div>
          <h3 className={styles.sectionTitle}>{t('summary')}</h3>
          <p className={styles.sectionDesc}>
            {tSections('basicsDesc')}
          </p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span
            style={{
              fontFamily: 'var(--p-font-mono)',
              fontSize: '11px',
              color: wordCount >= 30 && wordCount <= 75 ? 'var(--p-status-nominal)' : 'var(--text-tertiary)',
            }}
          >
            {t('wordCount', { count: wordCount })}
          </span>
          <InfoTooltip
            icon="lightbulb"
            title={t('atsTipTitle')}
            content={t('atsTipBody')}
            align="right"
          />
        </div>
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

      <div className={styles.fieldGroup} style={{ marginTop: 'var(--p-sp-12)' }}>
        <label className={styles.label}>{t('objective')}</label>
        <textarea
          className={styles.textarea}
          rows={4}
          value={objective}
          onChange={(e) => updatePersonalInfo('objective', e.target.value)}
          placeholder={t('objectivePlaceholder')}
        />
      </div>
    </div>
  );
}
