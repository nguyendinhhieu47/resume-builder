/**
 * @file certifications-form.tsx
 * @description Form editor for professional certifications, honors, and credentials.
 */

'use client';

import React from 'react';
import { useTranslations } from 'next-intl';
import { Plus, Trash2, Eye, EyeOff } from 'lucide-react';
import type { UseCvBuilderReturn } from '../../hooks/use-cv-builder';
import styles from './editor-forms.module.css';

interface CertificationsFormProps {
  builder: UseCvBuilderReturn;
  embedded?: boolean;
  /** When set, render only this entry (drill-down detail view). */
  entryId?: string;
}

export function CertificationsForm({ builder, embedded = false, entryId }: CertificationsFormProps) {
  const {
    cv,
    addCertification,
    updateCertification,
    removeCertification,
    toggleCertificationVisibility,
  } = builder;

  const t = useTranslations('workbench.certifications');
  const tExp = useTranslations('workbench.experience');
  const certifications = cv.content.certifications || [];

  const content = (
    <>
      {!embedded && (
        <div className={styles.sectionHeader}>
          <div>
            <h3 className={styles.sectionTitle}>{t('sectionTitle')}</h3>
            <p className={styles.sectionDesc}>{t('sectionDesc')}</p>
          </div>
          <button type="button" className="btn btn--secondary" onClick={addCertification}>
            <Plus size={14} /> {t('addCertification')}
          </button>
        </div>
      )}

      {certifications.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '32px 0', color: 'var(--text-tertiary)' }}>
          <p>{t('emptyCertifications')}</p>
          <button type="button" className="btn btn--primary" onClick={addCertification}>
            <Plus size={14} /> {t('addFirstCertification')}
          </button>
        </div>
      ) : null}

      {certifications.map((cert, idx) => {
        if (entryId && cert.id !== entryId) return null;
        const isHidden = Boolean(cert.hidden);

        return (
          <div
            key={cert.id}
            className={`${styles.entryCard} ${isHidden ? styles.entryCardHidden : ''}`}
          >
            <div className={styles.entryTopBar}>
              <div className={styles.entryHeading}>
                <span>#{idx + 1}</span>
                <span>{cert.title || t('untitledCertificate')}</span>
                <span style={{ color: 'var(--text-tertiary)' }}>·</span>
                <span>{cert.issuer || t('issuerDefault')}</span>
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
                  onClick={() => toggleCertificationVisibility(cert.id)}
                  title={isHidden ? tExp('includePdf') : tExp('hidePdf')}
                >
                  {isHidden ? <EyeOff size={14} /> : <Eye size={14} />}
                </button>
                <button
                  type="button"
                  className={`${styles.iconBtn} ${styles.iconBtnDanger}`}
                  onClick={() => removeCertification(cert.id)}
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
                  value={cert.title}
                  placeholder={t('titlePlaceholder')}
                  onChange={(e) =>
                    updateCertification(cert.id, { title: e.target.value })
                  }
                />
              </div>

              <div className={styles.fieldGroup}>
                <label className={styles.label}>{t('issuer')}</label>
                <input
                  type="text"
                  className={styles.input}
                  value={cert.issuer}
                  placeholder={t('issuerPlaceholder')}
                  onChange={(e) =>
                    updateCertification(cert.id, { issuer: e.target.value })
                  }
                />
              </div>

              <div className={styles.fieldGroup}>
                <label className={styles.label}>{t('date')}</label>
                <input
                  type="text"
                  className={styles.input}
                  value={cert.date || ''}
                  placeholder={t('datePlaceholder')}
                  onChange={(e) =>
                    updateCertification(cert.id, { date: e.target.value })
                  }
                />
              </div>

              <div className={styles.fieldGroup}>
                <label className={styles.label}>{t('url')}</label>
                <input
                  type="text"
                  className={styles.input}
                  value={cert.url || ''}
                  placeholder={t('urlPlaceholder')}
                  onChange={(e) =>
                    updateCertification(cert.id, { url: e.target.value })
                  }
                />
              </div>

              <div className={`${styles.fieldGroup} ${styles.fullWidth}`}>
                <label className={styles.label}>{t('date')}</label>
                <input
                  type="text"
                  className={styles.input}
                  value={cert.description || ''}
                  placeholder="e.g. Credential ID: AWS-SAP-7489201"
                  onChange={(e) =>
                    updateCertification(cert.id, { description: e.target.value })
                  }
                />
              </div>
            </div>
          </div>
        );
      })}

      <button type="button" className={styles.addBtn} onClick={addCertification} style={{ marginTop: 'var(--p-sp-8)' }}>
        <Plus size={14} /> {t('addAnotherCertification')}
      </button>
    </>
  );

  if (embedded) {
    return content;
  }

  return (
    <div className={styles.editorContainer}>
      {content}
    </div>
  );
}

