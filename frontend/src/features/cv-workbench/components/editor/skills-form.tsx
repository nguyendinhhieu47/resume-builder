/**
 * @file skills-form.tsx
 * @description Form editor for technical and professional skills with category grouping, tag management, and visibility toggling.
 */

'use client';

import React, { useState } from 'react';
import { Plus, Trash2, Eye, EyeOff, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import {
  levelToProficiency,
  resolveSkillLevel,
} from '@/lib/pdf-engine/template-specs';
import type { UseCvBuilderReturn } from '../../hooks/use-cv-builder';
import styles from './editor.module.css';

interface SkillsFormProps {
  builder: UseCvBuilderReturn;
  embedded?: boolean;
  /** When set, render only this entry (drill-down detail view). */
  entryId?: string;
}

export function SkillsForm({ builder, embedded = false, entryId }: SkillsFormProps) {
  const {
    cv,
    addSkill,
    updateSkill,
    removeSkill,
    toggleSkillVisibility,
    addSkillKeyword,
    removeSkillKeyword,
  } = builder;

  const t = useTranslations('workbench.skills');
  const skills = cv.content.skills;
  const [keywordInputs, setKeywordInputs] = useState<Record<string, string>>({});

  const handleKeywordChange = (id: string, value: string) => {
    setKeywordInputs((prev) => ({ ...prev, [id]: value }));
  };

  const handleAddKeyword = (id: string) => {
    const text = (keywordInputs[id] || '').trim();
    if (!text) return;
    addSkillKeyword(id, text);
    setKeywordInputs((prev) => ({ ...prev, [id]: '' }));
  };

  const handleKeyDown = (id: string, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleAddKeyword(id);
    }
  };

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
          <button type="button" className="btn btn--secondary" onClick={addSkill}>
            <Plus size={14} /> {t('addGroup')}
          </button>
        </div>
      )}

      {skills.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '32px 0', color: 'var(--text-tertiary)' }}>
          <p>{t('emptySkills')}</p>
          <button type="button" className="btn btn--primary" onClick={addSkill}>
            <Plus size={14} /> {t('addFirstGroup')}
          </button>
        </div>
      ) : null}

      {skills.map((group, idx) => {
        if (entryId && (group.id ?? `skill-${idx}`) !== entryId) return null;
        const isHidden = Boolean(group.hidden);
        const currentInput = keywordInputs[group.id || group.name] || '';

        return (
          <div
            key={group.id || `skill-${idx}`}
            className={`${styles.entryCard} ${isHidden ? styles.entryCardHidden : ''}`}
          >
            <div className={styles.entryTopBar}>
              <div className={styles.entryHeading}>
                <span>#{idx + 1}</span>
                <span>{group.name || t('untitledCategory')}</span>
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
                  onClick={() => toggleSkillVisibility(group.id || group.name)}
                  title={isHidden ? t('includePdf') : t('hidePdf')}
                >
                  {isHidden ? <EyeOff size={14} /> : <Eye size={14} />}
                </button>
                <button
                  type="button"
                  className={`${styles.iconBtn} ${styles.iconBtnDanger}`}
                  onClick={() => removeSkill(group.id || group.name)}
                  title={t('deleteGroup')}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </div>

            <div className={styles.formGrid}>
              <div className={styles.fieldGroup}>
                <label className={styles.label}>{t('categoryName')}</label>
                <input
                  type="text"
                  className={styles.input}
                  value={group.name}
                  placeholder={t('categoryPlaceholder')}
                  onChange={(e) =>
                    updateSkill(group.id || group.name, { name: e.target.value })
                  }
                />
              </div>

              <div className={styles.fieldGroup}>
                <label className={styles.label}>{t('proficiency')}</label>
                {(() => {
                  const { level: currentLevel } = resolveSkillLevel(group);
                  const levelNames: Record<number, string> = {
                    1: t('levelBeginner'),
                    2: t('levelBeginner'),
                    3: t('levelIntermediate'),
                    4: t('levelAdvanced'),
                    5: t('levelExpert'),
                  };
                  return (
                    <div className={styles.levelPicker}>
                      <div className={styles.levelDots} role="group" aria-label={t('proficiency')}>
                        {[1, 2, 3, 4, 5].map((step) => {
                          const active = step <= currentLevel;
                          return (
                            <button
                              key={step}
                              type="button"
                              className={`${styles.levelDot} ${active ? styles.levelDotActive : ''}`}
                              onClick={() =>
                                updateSkill(group.id || group.name, {
                                  level: step,
                                  proficiency: levelToProficiency(step),
                                })
                              }
                              aria-label={`${step}/5 · ${levelNames[step]}`}
                              aria-pressed={step === currentLevel}
                              title={`${step}/5 · ${levelNames[step]}`}
                            />
                          );
                        })}
                      </div>
                      <span className={styles.levelLabel}>
                        {currentLevel}/5 · {levelNames[currentLevel]}
                      </span>
                    </div>
                  );
                })()}
              </div>

              <div className={`${styles.fieldGroup} ${styles.fullWidth}`}>
                <label className={styles.label}>{t('skillsAndTools')}</label>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <input
                    type="text"
                    className={styles.input}
                    value={currentInput}
                    placeholder={t('toolsPlaceholder')}
                    onChange={(e) =>
                      handleKeywordChange(group.id || group.name, e.target.value)
                    }
                    onKeyDown={(e) => handleKeyDown(group.id || group.name, e)}
                  />
                  <button
                    type="button"
                    className="btn btn--secondary"
                    style={{ whiteSpace: 'nowrap' }}
                    onClick={() => handleAddKeyword(group.id || group.name)}
                  >
                    <Plus size={14} /> {t('add')}
                  </button>
                </div>

                <div className={styles.tagList}>
                  {(group.keywords || []).map((keyword, kIdx) => (
                    <span key={kIdx} className={styles.tagPill}>
                      <span>{keyword}</span>
                      <button
                        type="button"
                        className={styles.tagPillRemove}
                        onClick={() =>
                          removeSkillKeyword(group.id || group.name, keyword)
                        }
                        title={t('removeTag')}
                      >
                        <X size={12} />
                      </button>
                    </span>
                  ))}
                  {(!group.keywords || group.keywords.length === 0) && (
                    <span style={{ fontSize: '11px', color: 'var(--text-tertiary)', fontStyle: 'italic' }}>
                      {t('emptyKeywords')}
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>
        );
      })}

      <button type="button" className={styles.addBtn} onClick={addSkill} style={{ marginTop: 'var(--p-sp-8)' }}>
        <Plus size={14} /> {t('addAnotherGroup')}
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

