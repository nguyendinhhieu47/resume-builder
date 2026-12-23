/**
 * @file volunteer-form.tsx
 * @description Form editor for volunteer leadership, community service, and non-profit initiatives.
 */

'use client';

import React from 'react';
import { useTranslations } from 'next-intl';
import { Plus, Trash2, Eye, EyeOff } from 'lucide-react';
import type { UseCvBuilderReturn } from '../../hooks/use-cv-builder';
import { SortableBulletList } from './sortable-bullet-list';
import { WritingFindingChips } from './writing-finding-chips';
import styles from './editor.module.css';

interface VolunteerFormProps {
  builder: UseCvBuilderReturn;
  embedded?: boolean;
  /** When set, render only this entry (drill-down detail view). */
  entryId?: string;
}

export function VolunteerForm({ builder, embedded = false, entryId }: VolunteerFormProps) {
  const {
    cv,
    addVolunteer,
    updateVolunteer,
    removeVolunteer,
    toggleVolunteerVisibility,
    reorderEntryHighlights,
  } = builder;
  const t = useTranslations('workbench.volunteer');
  const tExp = useTranslations('workbench.experience');
  const tSec = useTranslations('workbench.sections');
  const volunteer = cv.content.volunteer || [];

  const handleHighlightChange = (volId: string, hIndex: number, text: string) => {
    const vol = volunteer.find((v) => v.id === volId);
    if (!vol) return;
    const nextHighlights = [...(vol.highlights || [])];
    nextHighlights[hIndex] = text;
    updateVolunteer(volId, { highlights: nextHighlights });
  };

  const handleAddHighlight = (volId: string) => {
    const vol = volunteer.find((v) => v.id === volId);
    if (!vol) return;
    updateVolunteer(volId, { highlights: [...(vol.highlights || []), ''] });
  };

  const handleRemoveHighlight = (volId: string, hIndex: number) => {
    const vol = volunteer.find((v) => v.id === volId);
    if (!vol) return;
    const nextHighlights = (vol.highlights || []).filter((_, i) => i !== hIndex);
    updateVolunteer(volId, { highlights: nextHighlights.length > 0 ? nextHighlights : [''] });
  };

  const content = (
    <>
      {!embedded && (
        <div className={styles.sectionHeader}>
          <div>
            <h3 className={styles.sectionTitle}>{t('sectionTitle')}</h3>
            <p className={styles.sectionDesc}>{t('sectionDesc')}</p>
          </div>
          <button type="button" className="btn btn--secondary" onClick={addVolunteer}>
            <Plus size={14} /> {t('addVolunteer')}
          </button>
        </div>
      )}

      {volunteer.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '32px 0', color: 'var(--text-tertiary)' }}>
          <p>{t('emptyVolunteer')}</p>
          <button type="button" className="btn btn--primary" onClick={addVolunteer}>
            <Plus size={14} /> {t('addFirstVolunteer')}
          </button>
        </div>
      ) : null}

      {volunteer.map((vol, idx) => {
        if (entryId && vol.id !== entryId) return null;
        const isHidden = Boolean(vol.hidden);

        return (
          <div
            key={vol.id}
            className={`${styles.entryCard} ${isHidden ? styles.entryCardHidden : ''}`}
          >
            <div className={styles.entryTopBar}>
              <div className={styles.entryHeading}>
                <span>#{idx + 1}</span>
                <span>{vol.position || t('positionDefault')}</span>
                <span style={{ color: 'var(--text-tertiary)' }}>·</span>
                <span>{vol.organization || t('organizationDefault')}</span>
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
                  onClick={() => toggleVolunteerVisibility(vol.id)}
                  title={isHidden ? tExp('includePdf') : tExp('hidePdf')}
                >
                  {isHidden ? <EyeOff size={14} /> : <Eye size={14} />}
                </button>
                <button
                  type="button"
                  className={`${styles.iconBtn} ${styles.iconBtnDanger}`}
                  onClick={() => removeVolunteer(vol.id)}
                  title={tExp('deleteEntry')}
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
                  value={vol.position}
                  onChange={(e) => updateVolunteer(vol.id, { position: e.target.value })}
                  placeholder={t('positionPlaceholder')}
                />
              </div>

              <div className={styles.fieldGroup}>
                <label className={styles.label}>{t('organization')}</label>
                <input
                  type="text"
                  className={styles.input}
                  value={vol.organization}
                  onChange={(e) => updateVolunteer(vol.id, { organization: e.target.value })}
                  placeholder={t('organizationPlaceholder')}
                />
              </div>

              <div className={styles.fieldGroup}>
                <label className={styles.label}>{t('location')}</label>
                <input
                  type="text"
                  className={styles.input}
                  value={vol.location || ''}
                  onChange={(e) => updateVolunteer(vol.id, { location: e.target.value })}
                  placeholder={t('locationPlaceholder')}
                />
              </div>

              <div className={styles.fieldGroup}>
                <label className={styles.label}>Website / URL</label>
                <input
                  type="url"
                  className={styles.input}
                  value={vol.url || ''}
                  onChange={(e) => updateVolunteer(vol.id, { url: e.target.value })}
                  placeholder="https://..."
                />
              </div>

              <div className={styles.fieldGroup}>
                <label className={styles.label}>{t('startDate')}</label>
                <input
                  type="text"
                  className={styles.input}
                  value={vol.startDate || ''}
                  onChange={(e) => updateVolunteer(vol.id, { startDate: e.target.value })}
                  placeholder={t('startDatePlaceholder')}
                />
              </div>

              <div className={styles.fieldGroup}>
                <label className={styles.label}>{t('endDate')}</label>
                <input
                  type="text"
                  className={styles.input}
                  value={vol.isCurrentRole ? tExp('present') : vol.endDate || ''}
                  disabled={vol.isCurrentRole}
                  onChange={(e) => updateVolunteer(vol.id, { endDate: e.target.value })}
                  placeholder={t('endDatePlaceholder')}
                />
                <label
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    fontSize: '11px',
                    marginTop: '4px',
                    cursor: 'pointer',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={vol.isCurrentRole}
                    onChange={(e) =>
                      updateVolunteer(vol.id, {
                        isCurrentRole: e.target.checked,
                        endDate: e.target.checked ? null : vol.endDate,
                      })
                    }
                  />
                  <span>{tExp('present')}</span>
                </label>
              </div>

              {/* Impact Highlights */}
              <div className={`${styles.fieldGroup} ${styles.fieldFull}`}>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    marginBottom: '6px',
                  }}
                >
                  <label className={styles.label} style={{ marginBottom: 0 }}>
                    {t('highlights')}
                  </label>
                  <button
                    type="button"
                    className="btn btn--secondary"
                    style={{ fontSize: '11px', padding: '2px 8px' }}
                    onClick={() => handleAddHighlight(vol.id)}
                  >
                    <Plus size={11} /> {t('addHighlight')}
                  </button>
                </div>

                <SortableBulletList
                  className={styles.bulletListWrap}
                  bullets={vol.highlights || []}
                  onReorder={(fromIdx, toIdx) =>
                    reorderEntryHighlights('volunteer', vol.id, fromIdx, toIdx)
                  }
                  renderBullet={(bullet, bIdx, handleProps) => (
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
                          onChange={(e) => handleHighlightChange(vol.id, bIdx, e.target.value)}
                          placeholder={t('highlightPlaceholder')}
                        />
                        <button
                          type="button"
                          className={`${styles.iconBtn} ${styles.iconBtnDanger}`}
                          onClick={() => handleRemoveHighlight(vol.id, bIdx)}
                          title={tExp('removeBullet')}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                      <WritingFindingChips text={bullet} field="bullet" />
                    </div>
                  )}
                />
              </div>
            </div>
          </div>
        );
      })}

      {volunteer.length > 0 && (
        <button
          type="button"
          className="btn btn--secondary"
          onClick={addVolunteer}
          style={{ width: '100%', marginTop: '12px' }}
        >
          <Plus size={14} /> {t('addAnotherVolunteer')}
        </button>
      )}
    </>
  );

  return <div className={embedded ? styles.embeddedForm : styles.formContainer}>{content}</div>;
}
