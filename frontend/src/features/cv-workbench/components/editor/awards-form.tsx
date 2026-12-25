/**
 * @file awards-form.tsx
 * @description Form editor for honors, competitions, academic awards, and industry recognitions.
 */

'use client';

import React from 'react';
import { useTranslations } from 'next-intl';
import { Plus, Trash2, Eye, EyeOff } from 'lucide-react';
import type { UseCvBuilderReturn } from '../../hooks/use-cv-builder';
import styles from './editor-forms.module.css';

interface AwardsFormProps {
  builder: UseCvBuilderReturn;
  embedded?: boolean;
  /** When set, render only this entry (drill-down detail view). */
  entryId?: string;
}

export function AwardsForm({ builder, embedded = false, entryId }: AwardsFormProps) {
  const { cv, addAward, updateAward, removeAward, toggleAwardVisibility } = builder;
  const t = useTranslations('workbench.awards');
  const tExp = useTranslations('workbench.experience');
  const awards = cv.content.awards || [];

  const content = (
    <>
      {!embedded && (
        <div className={styles.sectionHeader}>
          <div>
            <h3 className={styles.sectionTitle}>{t('sectionTitle')}</h3>
            <p className={styles.sectionDesc}>{t('sectionDesc')}</p>
          </div>
          <button type="button" className="btn btn--secondary" onClick={addAward}>
            <Plus size={14} /> {t('addAward')}
          </button>
        </div>
      )}

      {awards.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '32px 0', color: 'var(--text-tertiary)' }}>
          <p>{t('emptyAwards')}</p>
          <button type="button" className="btn btn--primary" onClick={addAward}>
            <Plus size={14} /> {t('addFirstAward')}
          </button>
        </div>
      ) : null}

      {awards.map((award, idx) => {
        if (entryId && award.id !== entryId) return null;
        const isHidden = Boolean(award.hidden);

        return (
          <div
            key={award.id}
            className={`${styles.entryCard} ${isHidden ? styles.entryCardHidden : ''}`}
          >
            <div className={styles.entryTopBar}>
              <div className={styles.entryHeading}>
                <span>#{idx + 1}</span>
                <span>{award.title || t('untitledAward')}</span>
                <span style={{ color: 'var(--text-tertiary)' }}>·</span>
                <span>{award.awarder || t('awarderDefault')}</span>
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
                  onClick={() => toggleAwardVisibility(award.id)}
                  title={isHidden ? tExp('includePdf') : tExp('hidePdf')}
                >
                  {isHidden ? <EyeOff size={14} /> : <Eye size={14} />}
                </button>
                <button
                  type="button"
                  className={`${styles.iconBtn} ${styles.iconBtnDanger}`}
                  onClick={() => removeAward(award.id)}
                  title={tExp('deleteEntry')}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </div>

            <div className={styles.formGrid}>
              <div className={styles.fieldGroup}>
                <label className={styles.label}>{t('title')}</label>
                <input
                  type="text"
                  className={styles.input}
                  value={award.title}
                  onChange={(e) => updateAward(award.id, { title: e.target.value })}
                  placeholder={t('titlePlaceholder')}
                />
              </div>

              <div className={styles.fieldGroup}>
                <label className={styles.label}>{t('awarder')}</label>
                <input
                  type="text"
                  className={styles.input}
                  value={award.awarder}
                  onChange={(e) => updateAward(award.id, { awarder: e.target.value })}
                  placeholder={t('awarderPlaceholder')}
                />
              </div>

              <div className={styles.fieldGroup}>
                <label className={styles.label}>{t('date')}</label>
                <input
                  type="text"
                  className={styles.input}
                  value={award.date || ''}
                  onChange={(e) => updateAward(award.id, { date: e.target.value })}
                  placeholder={t('datePlaceholder')}
                />
              </div>

              <div className={styles.fieldGroup}>
                <label className={styles.label}>URL</label>
                <input
                  type="url"
                  className={styles.input}
                  value={award.url || ''}
                  onChange={(e) => updateAward(award.id, { url: e.target.value })}
                  placeholder="https://..."
                />
              </div>

              <div className={`${styles.fieldGroup} ${styles.fieldFull}`}>
                <label className={styles.label}>{t('summary')}</label>
                <textarea
                  className={styles.textarea}
                  rows={2}
                  value={award.description || ''}
                  onChange={(e) => updateAward(award.id, { description: e.target.value })}
                  placeholder={t('summaryPlaceholder')}
                />
              </div>
            </div>
          </div>
        );
      })}

      {awards.length > 0 && (
        <button
          type="button"
          className="btn btn--secondary"
          onClick={addAward}
          style={{ width: '100%', marginTop: '12px' }}
        >
          <Plus size={14} /> {t('addAnotherAward')}
        </button>
      )}
    </>
  );

  return <div className={embedded ? styles.embeddedForm : styles.formContainer}>{content}</div>;
}
