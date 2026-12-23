/**
 * @file education-form.tsx
 * @description Form editor for Education entries with visibility toggles and full i18n support.
 */

'use client';

import React from 'react';
import { Eye, EyeOff, Trash2, Plus } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { UseCvBuilderReturn } from '../../hooks/use-cv-builder';
import { SortableBulletList } from './sortable-bullet-list';
import { WritingFindingChips } from './writing-finding-chips';
import styles from './editor.module.css';

interface EducationFormProps {
  builder: UseCvBuilderReturn;
  embedded?: boolean;
  /** When set, render only this entry (drill-down detail view). */
  entryId?: string;
}

export function EducationForm({ builder, embedded = false, entryId }: EducationFormProps) {
  const {
    cv,
    addEducation,
    updateEducation,
    removeEducation,
    toggleEducationVisibility,
    reorderEntryHighlights,
  } = builder;

  const t = useTranslations('workbench.education');
  const tSec = useTranslations('workbench.sections');
  const educations = cv.content.education;

  const content = (
    <>
      {!embedded && (
        <div className={styles.sectionHeader}>
          <div>
            <h3 className={styles.sectionTitle}>{t('sectionTitle')}</h3>
            <p className={styles.sectionDesc}>
              {t('sectionDesc')}
            </p>
          </div>
          <button type="button" className="btn btn--secondary" onClick={addEducation}>
            <Plus size={14} /> {t('addEducation')}
          </button>
        </div>
      )}

      {educations.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '32px 0', color: 'var(--text-tertiary)' }}>
          <p>{t('emptyEducation')}</p>
          <button type="button" className="btn btn--primary" onClick={addEducation}>
            <Plus size={14} /> {t('addFirstEducation')}
          </button>
        </div>
      ) : null}

      {educations.map((edu, idx) => {
        if (entryId && edu.id !== entryId) return null;
        const isHidden = Boolean(edu.hidden);

        return (
          <div
            key={edu.id}
            className={`${styles.entryCard} ${isHidden ? styles.entryCardHidden : ''}`}
          >
            <div className={styles.entryTopBar}>
              <div className={styles.entryHeading}>
                <span>#{idx + 1}</span>
                <span>{edu.degree || t('degreeDefault')}</span>
                <span style={{ color: 'var(--text-tertiary)' }}>@</span>
                <span>{edu.institution || t('institutionDefault')}</span>
                {isHidden ? (
                  <span className="badge badge--neutral" style={{ fontSize: '10px' }}>
                    {t('hiddenBadge')}
                  </span>
                ) : null}
              </div>

              <div className={styles.entryActions}>
                <button
                  type="button"
                  className={styles.iconBtn}
                  onClick={() => toggleEducationVisibility(edu.id)}
                  title={isHidden ? t('includePdf') : t('hidePdf')}
                >
                  {isHidden ? <EyeOff size={14} /> : <Eye size={14} />}
                </button>
                <button
                  type="button"
                  className={`${styles.iconBtn} ${styles.iconBtnDanger}`}
                  onClick={() => removeEducation(edu.id)}
                  title={t('deleteEntry')}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </div>

            <div className={styles.formGrid}>
              <div className={styles.fieldGroup}>
                <label className={styles.label}>{t('degree')}</label>
                <input
                  type="text"
                  className={styles.input}
                  value={edu.degree}
                  onChange={(e) => updateEducation(edu.id, { degree: e.target.value })}
                  placeholder={t('degreePlaceholder')}
                />
              </div>

              <div className={styles.fieldGroup}>
                <label className={styles.label}>{t('institution')}</label>
                <input
                  type="text"
                  className={styles.input}
                  value={edu.institution}
                  onChange={(e) => updateEducation(edu.id, { institution: e.target.value })}
                  placeholder={t('institutionPlaceholder')}
                />
              </div>

              <div className={styles.fieldGroup}>
                <label className={styles.label}>{t('field')}</label>
                <input
                  type="text"
                  className={styles.input}
                  value={edu.field}
                  onChange={(e) => updateEducation(edu.id, { field: e.target.value })}
                  placeholder={t('fieldPlaceholder')}
                />
              </div>

              <div className={styles.fieldGroup}>
                <label className={styles.label}>{t('gpa')}</label>
                <input
                  type="text"
                  className={styles.input}
                  value={edu.gpa ?? ''}
                  onChange={(e) => updateEducation(edu.id, { gpa: e.target.value })}
                  placeholder={t('gpaPlaceholder')}
                />
              </div>

              <div className={styles.fieldGroup}>
                <label className={styles.label}>{t('startDate')}</label>
                <input
                  type="text"
                  className={styles.input}
                  value={edu.startDate}
                  onChange={(e) => updateEducation(edu.id, { startDate: e.target.value })}
                  placeholder={t('startDatePlaceholder')}
                />
              </div>

              <div className={styles.fieldGroup}>
                <label className={styles.label}>{t('endDate')}</label>
                <input
                  type="text"
                  className={styles.input}
                  value={edu.endDate ?? ''}
                  onChange={(e) => updateEducation(edu.id, { endDate: e.target.value })}
                  placeholder={t('endDatePlaceholder')}
                />
              </div>
            </div>

            <div className={styles.bulletListWrap}>
              <label className={styles.label}>{t('highlightsLabel')}</label>
              <SortableBulletList
                bullets={edu.highlights ?? []}
                onReorder={(fromIdx, toIdx) =>
                  reorderEntryHighlights('education', edu.id, fromIdx, toIdx)
                }
                renderBullet={(item, bIdx, handleProps) => (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    <div className={styles.bulletItem}>
                      <span
                        {...handleProps}
                        className={styles.bulletDragHandle}
                        title={tSec('dragBullet')}
                        aria-label={tSec('dragBullet')}
                      >
                        •
                      </span>
                      <input
                        type="text"
                        className={`${styles.input} ${styles.bulletInput}`}
                        value={item}
                        onChange={(e) => {
                          const updated = [...(edu.highlights ?? [])];
                          updated[bIdx] = e.target.value;
                          updateEducation(edu.id, { highlights: updated });
                        }}
                        placeholder={t('highlightPlaceholder')}
                      />
                      <button
                        type="button"
                        className={`${styles.iconBtn} ${styles.iconBtnDanger}`}
                        onClick={() => {
                          const updated = (edu.highlights ?? []).filter((_, i) => i !== bIdx);
                          updateEducation(edu.id, { highlights: updated });
                        }}
                        title={t('removeHighlight')}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                    <WritingFindingChips text={item} field="educationBullet" />
                  </div>
                )}
              />
              <button
                type="button"
                className="btn btn--secondary"
                onClick={() =>
                  updateEducation(edu.id, { highlights: [...(edu.highlights ?? []), ''] })
                }
                style={{ alignSelf: 'flex-start' }}
              >
                <Plus size={13} /> {t('addHighlight')}
              </button>
            </div>
          </div>
        );
      })}

      <button
        type="button"
        className="btn btn--secondary"
        onClick={addEducation}
        style={{ width: '100%', justifyContent: 'center', marginTop: 'var(--p-sp-8)' }}
      >
        <Plus size={14} /> {t('addAnotherEducation')}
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

