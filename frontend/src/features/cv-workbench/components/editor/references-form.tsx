/**
 * @file references-form.tsx
 * @description Form editor for professional references and endorsements.
 */

'use client';

import React from 'react';
import { useTranslations } from 'next-intl';
import { Plus, Trash2, Eye, EyeOff } from 'lucide-react';
import type { UseCvBuilderReturn } from '../../hooks/use-cv-builder';
import styles from './editor-forms.module.css';

interface ReferencesFormProps {
  builder: UseCvBuilderReturn;
  embedded?: boolean;
  /** When set, render only this entry (drill-down detail view). */
  entryId?: string;
}

export function ReferencesForm({ builder, embedded = false, entryId }: ReferencesFormProps) {
  const { cv, addReference, updateReference, removeReference, toggleReferenceVisibility } = builder;
  const t = useTranslations('workbench.references');
  const tExp = useTranslations('workbench.experience');
  const references = cv.content.references || [];

  const content = (
    <>
      {!embedded && (
        <div className={styles.sectionHeader}>
          <div>
            <h3 className={styles.sectionTitle}>{t('sectionTitle')}</h3>
            <p className={styles.sectionDesc}>{t('sectionDesc')}</p>
          </div>
          <button type="button" className="btn btn--secondary" onClick={addReference}>
            <Plus size={14} /> {t('addReference')}
          </button>
        </div>
      )}

      {references.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '32px 0', color: 'var(--text-tertiary)' }}>
          <p>{t('emptyReferences')}</p>
          <button type="button" className="btn btn--primary" onClick={addReference}>
            <Plus size={14} /> {t('addFirstReference')}
          </button>
        </div>
      ) : null}

      {references.map((ref, idx) => {
        if (entryId && ref.id !== entryId) return null;
        const isHidden = Boolean(ref.hidden);

        return (
          <div
            key={ref.id}
            className={`${styles.entryCard} ${isHidden ? styles.entryCardHidden : ''}`}
          >
            <div className={styles.entryTopBar}>
              <div className={styles.entryHeading}>
                <span>#{idx + 1}</span>
                <span>{ref.name || t('name')}</span>
                <span style={{ color: 'var(--text-tertiary)' }}>·</span>
                <span>{ref.company || t('company')}</span>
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
                  onClick={() => toggleReferenceVisibility(ref.id)}
                  title={isHidden ? tExp('includePdf') : tExp('hidePdf')}
                >
                  {isHidden ? <EyeOff size={14} /> : <Eye size={14} />}
                </button>
                <button
                  type="button"
                  className={`${styles.iconBtn} ${styles.iconBtnDanger}`}
                  onClick={() => removeReference(ref.id)}
                  title={tExp('deleteEntry')}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </div>

            <div className={styles.formGrid}>
              <div className={styles.fieldGroup}>
                <label className={styles.label}>{t('name')}</label>
                <input
                  type="text"
                  className={styles.input}
                  value={ref.name}
                  onChange={(e) => updateReference(ref.id, { name: e.target.value })}
                  placeholder={t('namePlaceholder')}
                />
              </div>

              <div className={styles.fieldGroup}>
                <label className={styles.label}>{t('position')}</label>
                <input
                  type="text"
                  className={styles.input}
                  value={ref.position}
                  onChange={(e) => updateReference(ref.id, { position: e.target.value })}
                  placeholder={t('positionPlaceholder')}
                />
              </div>

              <div className={styles.fieldGroup}>
                <label className={styles.label}>{t('company')}</label>
                <input
                  type="text"
                  className={styles.input}
                  value={ref.company}
                  onChange={(e) => updateReference(ref.id, { company: e.target.value })}
                  placeholder={t('companyPlaceholder')}
                />
              </div>

              <div className={styles.fieldGroup}>
                <label className={styles.label}>{t('email')}</label>
                <input
                  type="email"
                  className={styles.input}
                  value={ref.email || ''}
                  onChange={(e) => updateReference(ref.id, { email: e.target.value })}
                  placeholder={t('emailPlaceholder')}
                />
              </div>

              <div className={styles.fieldGroup}>
                <label className={styles.label}>{t('phone')}</label>
                <input
                  type="tel"
                  className={styles.input}
                  value={ref.phone || ''}
                  onChange={(e) => updateReference(ref.id, { phone: e.target.value })}
                  placeholder={t('phonePlaceholder')}
                />
              </div>

              <div className={`${styles.fieldGroup} ${styles.fieldFull}`}>
                <label className={styles.label}>{t('summary')}</label>
                <textarea
                  className={styles.textarea}
                  rows={2}
                  value={ref.description || ''}
                  onChange={(e) => updateReference(ref.id, { description: e.target.value })}
                  placeholder={t('summaryPlaceholder')}
                />
              </div>
            </div>
          </div>
        );
      })}

      {references.length > 0 && (
        <button
          type="button"
          className="btn btn--secondary"
          onClick={addReference}
          style={{ width: '100%', marginTop: '12px' }}
        >
          <Plus size={14} /> {t('addAnotherReference')}
        </button>
      )}
    </>
  );

  return <div className={embedded ? styles.embeddedForm : styles.formContainer}>{content}</div>;
}
