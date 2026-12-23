/**
 * @file experience-form.tsx
 * @description Form editor for Work Experience with Google XYZ compliance hints and visibility toggles.
 */

'use client';

import React from 'react';
import { Eye, EyeOff, Trash2, Plus, Sparkles, CheckCircle2, Check, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { UseCvBuilderReturn } from '../../hooks/use-cv-builder';
import { auditBulletPoint } from '../../lib/ats-evaluator';
import { SortableBulletList } from './sortable-bullet-list';
import { WritingFindingChips } from './writing-finding-chips';
import styles from './editor.module.css';

interface ExperienceFormProps {
  builder: UseCvBuilderReturn;
  embedded?: boolean;
  /** When set, render only this entry (drill-down detail view). */
  entryId?: string;
}

export function ExperienceForm({ builder, embedded = false, entryId }: ExperienceFormProps) {
  const {
    cv,
    addExperience,
    updateExperience,
    removeExperience,
    toggleExperienceVisibility,
    reorderEntryHighlights,
  } = builder;

  const t = useTranslations('workbench.experience');
  const tSec = useTranslations('workbench.sections');
  const experiences = cv.content.experience;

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
          <button type="button" className="btn btn--secondary" onClick={addExperience}>
            <Plus size={14} /> {t('addExperience')}
          </button>
        </div>
      )}

      {experiences.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '32px 0', color: 'var(--text-tertiary)' }}>
          <p>{t('emptyExperience')}</p>
          <button type="button" className="btn btn--primary" onClick={addExperience}>
            <Plus size={14} /> {t('addFirstExperience')}
          </button>
        </div>
      ) : null}

      {experiences.map((exp, idx) => {
        if (entryId && exp.id !== entryId) return null;
        const isHidden = Boolean(exp.hidden);

        return (
          <div
            key={exp.id}
            className={`${styles.entryCard} ${isHidden ? styles.entryCardHidden : ''}`}
          >
            <div className={styles.entryTopBar}>
              <div className={styles.entryHeading}>
                <span>#{idx + 1}</span>
                <span>{exp.position || t('untitledRole')}</span>
                <span style={{ color: 'var(--text-tertiary)' }}>@</span>
                <span>{exp.company || t('companyDefault')}</span>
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
                  onClick={() => toggleExperienceVisibility(exp.id)}
                  title={isHidden ? t('includePdf') : t('hidePdf')}
                >
                  {isHidden ? <EyeOff size={14} /> : <Eye size={14} />}
                </button>
                <button
                  type="button"
                  className={`${styles.iconBtn} ${styles.iconBtnDanger}`}
                  onClick={() => removeExperience(exp.id)}
                  title={t('deleteEntry')}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </div>

            <div className={styles.formGrid}>
              <div className={styles.fieldGroup}>
                <label className={styles.label}>{t('position')}</label>
                <input
                  type="text"
                  className={styles.input}
                  value={exp.position}
                  onChange={(e) => updateExperience(exp.id, { position: e.target.value })}
                  placeholder={t('positionPlaceholder')}
                />
              </div>

              <div className={styles.fieldGroup}>
                <label className={styles.label}>{t('company')}</label>
                <input
                  type="text"
                  className={styles.input}
                  value={exp.company}
                  onChange={(e) => updateExperience(exp.id, { company: e.target.value })}
                  placeholder={t('companyPlaceholder')}
                />
              </div>

              <div className={styles.fieldGroup}>
                <label className={styles.label}>{t('location')}</label>
                <input
                  type="text"
                  className={styles.input}
                  value={exp.location ?? ''}
                  onChange={(e) => updateExperience(exp.id, { location: e.target.value })}
                  placeholder={t('locationPlaceholder')}
                />
              </div>

              <div className={styles.fieldGroup}>
                <label className={styles.label}>{t('startDate')}</label>
                <input
                  type="text"
                  className={styles.input}
                  value={exp.startDate}
                  onChange={(e) => updateExperience(exp.id, { startDate: e.target.value })}
                  placeholder={t('startDatePlaceholder')}
                />
              </div>

              <div className={styles.fieldGroup}>
                <label className={styles.label}>
                  {exp.isCurrentRole ? t('endDateCurrent') : t('endDate')}
                </label>
                <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                  <input
                    type="text"
                    className={styles.input}
                    value={exp.isCurrentRole ? t('present') : exp.endDate ?? ''}
                    disabled={exp.isCurrentRole}
                    onChange={(e) => updateExperience(exp.id, { endDate: e.target.value })}
                    placeholder="YYYY-MM"
                  />
                  <label
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '4px',
                      fontFamily: 'var(--p-font-mono)',
                      fontSize: '11px',
                      color: 'var(--text-secondary)',
                      whiteSpace: 'nowrap',
                      cursor: 'pointer',
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={Boolean(exp.isCurrentRole)}
                      onChange={(e) =>
                        updateExperience(exp.id, {
                          isCurrentRole: e.target.checked,
                          endDate: e.target.checked ? null : exp.endDate,
                        })
                      }
                    />
                    {t('present')}
                  </label>
                </div>
              </div>
            </div>

            {/* Bullet Points with Google XYZ Formula Auditor */}
            <div className={styles.bulletListWrap}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                }}
              >
                <label className={styles.label}>{t('bulletPointsLabel')}</label>
                <span
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '4px',
                    fontFamily: 'var(--p-font-mono)',
                    fontSize: '10px',
                    color: 'var(--signal-accent)',
                  }}
                >
                  <Sparkles size={11} /> {t('xyzFormula')}
                </span>
              </div>

              <SortableBulletList
                bullets={exp.highlights}
                onReorder={(fromIdx, toIdx) =>
                  reorderEntryHighlights('experience', exp.id, fromIdx, toIdx)
                }
                renderBullet={(bullet, bIdx, handleProps) => {
                  const audit = auditBulletPoint(bullet);

                  return (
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
                        <textarea
                          className={`${styles.textarea} ${styles.bulletInput}`}
                          rows={2}
                          value={bullet}
                          onChange={(e) => {
                            const updated = [...exp.highlights];
                            updated[bIdx] = e.target.value;
                            updateExperience(exp.id, { highlights: updated });
                          }}
                          placeholder={t('bulletPlaceholder')}
                        />
                        <button
                          type="button"
                          className={`${styles.iconBtn} ${styles.iconBtnDanger}`}
                          onClick={() => {
                            const updated = exp.highlights.filter((_, i) => i !== bIdx);
                            updateExperience(exp.id, { highlights: updated });
                          }}
                          title={t('removeBullet')}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>

                      {/* Live Audit Chip */}
                      {bullet.trim() ? (
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '6px',
                            fontSize: '10px',
                            fontFamily: 'var(--p-font-mono)',
                            paddingLeft: '24px',
                          }}
                        >
                          {audit.hasActionVerb ? (
                            <span style={{ color: 'var(--p-status-nominal)', display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                              <Check size={11} strokeWidth={2.5} /> {t('verbLabel', { verb: audit.matchedVerb || '' })}
                            </span>
                          ) : (
                            <span style={{ color: 'var(--p-status-gap)', display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                              <X size={11} strokeWidth={2.5} /> {t('needVerb')}
                            </span>
                          )}
                          <span>·</span>
                          {audit.hasMetric ? (
                            <span style={{ color: 'var(--p-status-nominal)', display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                              <Check size={11} strokeWidth={2.5} /> {t('metricLabel', { metric: audit.matchedMetric || '' })}
                            </span>
                          ) : (
                            <span style={{ color: 'var(--text-tertiary)', display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                              <span>△</span> {t('needMetric')}
                            </span>
                          )}
                          {audit.score === 100 ? (
                            <span
                              className="badge badge--emerald"
                              style={{ fontSize: '9px', padding: '1px 5px', marginLeft: 'auto' }}
                            >
                              <CheckCircle2 size={10} /> {t('xyzMatch')}
                            </span>
                          ) : null}
                        </div>
                      ) : null}
                      <WritingFindingChips text={bullet} field="bullet" />
                    </div>
                  );
                }}
              />

              <button
                type="button"
                className={styles.addBtn}
                onClick={() => {
                  updateExperience(exp.id, {
                    highlights: [...exp.highlights, ''],
                  });
                }}
              >
                <Plus size={13} /> {t('addBullet')}
              </button>
            </div>
          </div>
        );
      })}

      <button
        type="button"
        className="btn btn--secondary"
        onClick={addExperience}
        style={{ width: '100%', justifyContent: 'center', marginTop: 'var(--p-sp-8)' }}
      >
        <Plus size={14} /> {t('addAnotherExperience')}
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

