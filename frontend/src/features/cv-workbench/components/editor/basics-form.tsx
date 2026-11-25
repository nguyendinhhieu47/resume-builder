/**
 * @file basics-form.tsx
 * @description Unified Form editor for Personal Details, Contact info, and Professional Summary.
 */

'use client';

import React from 'react';
import { useTranslations } from 'next-intl';
import type { UseCvBuilderReturn } from '../../hooks/use-cv-builder';
import styles from './editor.module.css';

interface BasicsFormProps {
  builder: UseCvBuilderReturn;
  embedded?: boolean;
}

export function BasicsForm({ builder, embedded = false }: BasicsFormProps) {
  const { cv, updatePersonalInfo, updateSummary } = builder;
  const t = useTranslations('workbench.basics');
  const tSections = useTranslations('workbench.sections');
  const info = cv.content.personalInfo;
  const summary = info.summary ?? '';
  const wordCount = summary.trim() ? summary.trim().split(/\s+/).length : 0;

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
            placeholder={t('headlinePlaceholder')}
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

        <div className={styles.fieldGroup}>
          <label className={styles.label}>{t('linkedin')}</label>
          <input
            type="url"
            className={styles.input}
            value={info.linkedin ?? ''}
            onChange={(e) => updatePersonalInfo('linkedin', e.target.value)}
            placeholder={t('linkedinPlaceholder')}
          />
        </div>

        <div className={styles.fieldGroup}>
          <label className={styles.label}>{t('github')}</label>
          <input
            type="url"
            className={styles.input}
            value={info.github ?? ''}
            onChange={(e) => updatePersonalInfo('github', e.target.value)}
            placeholder={t('githubPlaceholder')}
          />
        </div>

        {/* Professional Summary Field */}
        <div className={`${styles.fieldGroup} ${styles.fullWidth}`} style={{ marginTop: 'var(--p-sp-8)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2px' }}>
            <label className={styles.label}>{t('summary')}</label>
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
          <textarea
            className={styles.textarea}
            rows={5}
            value={summary}
            onChange={(e) => updateSummary(e.target.value)}
            placeholder={t('summaryPlaceholder')}
          />
        </div>

        <div
          className={styles.fullWidth}
          style={{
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

    if (embedded) {
      return content;
    }

    return (
      <div className={styles.editorContainer}>
        <div className={styles.sectionHeader}>
          <div>
            <h3 className={styles.sectionTitle}>{tSections('basics')}</h3>
            <p className={styles.sectionDesc}>
              {tSections('basicsDesc')}
            </p>
          </div>
        </div>
        {content}
      </div>
    );
  }

