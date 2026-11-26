/**
 * @file interests-form.tsx
 * @description Form editor for personal interests, hobbies, and extracurricular technical pursuits.
 */

'use client';

import React, { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Plus, Trash2, Eye, EyeOff, X } from 'lucide-react';
import type { UseCvBuilderReturn } from '../../hooks/use-cv-builder';
import styles from './editor.module.css';

interface InterestsFormProps {
  builder: UseCvBuilderReturn;
  embedded?: boolean;
  /** When set, render only this entry (drill-down detail view). */
  entryId?: string;
}

export function InterestsForm({ builder, embedded = false, entryId }: InterestsFormProps) {
  const {
    cv,
    addInterest,
    updateInterest,
    removeInterest,
    toggleInterestVisibility,
    addInterestKeyword,
    removeInterestKeyword,
  } = builder;

  const t = useTranslations('workbench.interests');
  const tExp = useTranslations('workbench.experience');
  const tSkills = useTranslations('workbench.skills');

  const interests = cv.content.interests || [];
  const [newKeywordInputs, setNewKeywordInputs] = useState<Record<string, string>>({});

  const handleAddKeyword = (interestId: string) => {
    const val = (newKeywordInputs[interestId] || '').trim();
    if (val) {
      addInterestKeyword(interestId, val);
      setNewKeywordInputs((prev) => ({ ...prev, [interestId]: '' }));
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>, interestId: string) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      handleAddKeyword(interestId);
    }
  };

  const content = (
    <>
      {!embedded && (
        <div className={styles.sectionHeader}>
          <div>
            <h3 className={styles.sectionTitle}>{t('sectionTitle')}</h3>
            <p className={styles.sectionDesc}>{t('sectionDesc')}</p>
          </div>
          <button type="button" className="btn btn--secondary" onClick={addInterest}>
            <Plus size={14} /> {t('addInterest')}
          </button>
        </div>
      )}

      {interests.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '32px 0', color: 'var(--text-tertiary)' }}>
          <p>{t('emptyInterests')}</p>
          <button type="button" className="btn btn--primary" onClick={addInterest}>
            <Plus size={14} /> {t('addFirstInterest')}
          </button>
        </div>
      ) : null}

      {interests.map((item, idx) => {
        if (entryId && item.id !== entryId) return null;
        const isHidden = Boolean(item.hidden);
        const keywords = item.keywords || [];

        return (
          <div
            key={item.id}
            className={`${styles.entryCard} ${isHidden ? styles.entryCardHidden : ''}`}
          >
            <div className={styles.entryTopBar}>
              <div className={styles.entryHeading}>
                <span>#{idx + 1}</span>
                <span>{item.name || t('untitledInterest')}</span>
                {keywords.length > 0 ? (
                  <span style={{ color: 'var(--text-tertiary)', fontSize: '11px' }}>
                    {t('itemsCount', { count: keywords.length })}
                  </span>
                ) : null}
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
                  onClick={() => toggleInterestVisibility(item.id)}
                  title={isHidden ? tExp('includePdf') : tExp('hidePdf')}
                >
                  {isHidden ? <EyeOff size={14} /> : <Eye size={14} />}
                </button>
                <button
                  type="button"
                  className={`${styles.iconBtn} ${styles.iconBtnDanger}`}
                  onClick={() => removeInterest(item.id)}
                  title={tExp('deleteEntry')}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </div>

            <div className={styles.formGrid}>
              <div className={`${styles.fieldGroup} ${styles.fieldFull}`}>
                <label className={styles.label}>{t('name')}</label>
                <input
                  type="text"
                  className={styles.input}
                  value={item.name}
                  onChange={(e) => updateInterest(item.id, { name: e.target.value })}
                  placeholder={t('namePlaceholder')}
                />
              </div>

              <div className={`${styles.fieldGroup} ${styles.fieldFull}`}>
                <label className={styles.label}>{t('keywordsLabel')}</label>
                <div style={{ display: 'flex', gap: '8px', marginBottom: '8px' }}>
                  <input
                    type="text"
                    className={styles.input}
                    value={newKeywordInputs[item.id] || ''}
                    onChange={(e) =>
                      setNewKeywordInputs((prev) => ({ ...prev, [item.id]: e.target.value }))
                    }
                    onKeyDown={(e) => handleKeyDown(e, item.id)}
                    placeholder={t('keywordsPlaceholder')}
                  />
                  <button
                    type="button"
                    className="btn btn--secondary"
                    onClick={() => handleAddKeyword(item.id)}
                  >
                    {tSkills('add')}
                  </button>
                </div>

                {keywords.length > 0 ? (
                  <div className={styles.keywordsList}>
                    {keywords.map((kw, kIdx) => (
                      <span key={kIdx} className={styles.keywordTag}>
                        <span>{kw}</span>
                        <button
                          type="button"
                          className={styles.removeTagBtn}
                          onClick={() => removeInterestKeyword(item.id, kw)}
                          title={`${tSkills('removeTag')}: ${kw}`}
                        >
                          <X size={11} />
                        </button>
                      </span>
                    ))}
                  </div>
                ) : (
                  <span style={{ fontSize: '11px', color: 'var(--text-tertiary)' }}>
                    {tSkills('emptyKeywords')}
                  </span>
                )}
              </div>
            </div>
          </div>
        );
      })}

      {interests.length > 0 && (
        <button
          type="button"
          className="btn btn--secondary"
          onClick={addInterest}
          style={{ width: '100%', marginTop: '12px' }}
        >
          <Plus size={14} /> {t('addAnotherInterest')}
        </button>
      )}
    </>
  );

  return <div className={embedded ? styles.embeddedForm : styles.formContainer}>{content}</div>;
}
