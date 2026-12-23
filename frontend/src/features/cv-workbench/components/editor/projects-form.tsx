/**
 * @file projects-form.tsx
 * @description Multi-industry form editor for Projects, Campaigns, Case Studies, or Publications
 * with preset-aware labels, tag pills, quantifiable outcome bullets, and visibility toggles.
 */

'use client';

import React, { useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { Eye, EyeOff, Trash2, Plus, Sparkles, CheckCircle2, X } from 'lucide-react';
import { getIndustryCopy } from '@/lib/resume-presets';
import type { UseCvBuilderReturn } from '../../hooks/use-cv-builder';
import { auditBulletPoint } from '../../lib/ats-evaluator';
import { SortableBulletList } from './sortable-bullet-list';
import { WritingFindingChips } from './writing-finding-chips';
import styles from './editor.module.css';

interface ProjectsFormProps {
  builder: UseCvBuilderReturn;
  embedded?: boolean;
  /** When set, render only this entry (drill-down detail view). */
  entryId?: string;
}

export function ProjectsForm({ builder, embedded = false, entryId }: ProjectsFormProps) {
  const {
    cv,
    addProject,
    updateProject,
    removeProject,
    toggleProjectVisibility,
    reorderEntryHighlights,
  } = builder;

  const locale = useLocale();
  const t = useTranslations('workbench.projects');
  const tExp = useTranslations('workbench.experience');
  const tSec = useTranslations('workbench.sections');
  const industryCopy = getIndustryCopy(cv.designConfig?.industry, locale);

  const projects = cv.content.projects;
  const [techInputs, setTechInputs] = useState<Record<string, string>>({});

  const handleTechChange = (id: string, val: string) => {
    setTechInputs((prev) => ({ ...prev, [id]: val }));
  };

  const handleAddTech = (id: string) => {
    const text = (techInputs[id] || '').trim();
    if (!text) return;
    const project = projects.find((p) => p.id === id);
    if (!project) return;
    const currentTech = project.technologies || [];
    updateProject(id, { technologies: [...currentTech, text] });
    setTechInputs((prev) => ({ ...prev, [id]: '' }));
  };

  const handleRemoveTech = (id: string, tech: string) => {
    const project = projects.find((p) => p.id === id);
    if (!project) return;
    updateProject(id, {
      technologies: (project.technologies || []).filter((item) => item !== tech),
    });
  };

  const handleHighlightChange = (id: string, index: number, value: string) => {
    const project = projects.find((p) => p.id === id);
    if (!project) return;
    const updated = [...(project.highlights || [])];
    updated[index] = value;
    updateProject(id, { highlights: updated });
  };

  const handleAddHighlight = (id: string) => {
    const project = projects.find((p) => p.id === id);
    if (!project) return;
    updateProject(id, {
      highlights: [...(project.highlights || []), ''],
    });
  };

  const handleRemoveHighlight = (id: string, index: number) => {
    const project = projects.find((p) => p.id === id);
    if (!project) return;
    const updated = (project.highlights || []).filter((_, i) => i !== index);
    updateProject(id, { highlights: updated });
  };

  const content = (
    <>
      {!embedded && (
        <div className={styles.sectionHeader}>
          <div>
            <h3 className={styles.sectionTitle}>{industryCopy.projectSectionTitle}</h3>
            <p className={styles.sectionDesc}>{t('sectionDesc')}</p>
          </div>
          <button type="button" className="btn btn--secondary" onClick={addProject}>
            <Plus size={14} /> {t('addProject')}
          </button>
        </div>
      )}

      {projects.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '32px 0', color: 'var(--text-tertiary)' }}>
          <p>{t('emptyProjects')}</p>
          <button type="button" className="btn btn--primary" onClick={addProject}>
            <Plus size={14} /> {t('addFirstProject')}
          </button>
        </div>
      ) : null}

      {projects.map((proj, idx) => {
        if (entryId && proj.id !== entryId) return null;
        const isHidden = Boolean(proj.hidden);
        const currentTechInput = techInputs[proj.id] || '';

        return (
          <div
            key={proj.id}
            className={`${styles.entryCard} ${isHidden ? styles.entryCardHidden : ''}`}
          >
            <div className={styles.entryTopBar}>
              <div className={styles.entryHeading}>
                <span>#{idx + 1}</span>
                <span>{proj.name || t('untitledProject')}</span>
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
                  onClick={() => toggleProjectVisibility(proj.id)}
                  title={isHidden ? tExp('includePdf') : tExp('hidePdf')}
                >
                  {isHidden ? <EyeOff size={14} /> : <Eye size={14} />}
                </button>
                <button
                  type="button"
                  className={`${styles.iconBtn} ${styles.iconBtnDanger}`}
                  onClick={() => removeProject(proj.id)}
                  title={tExp('deleteEntry')}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </div>

            <div className={styles.formGrid}>
              <div className={styles.fieldGroup}>
                <label className={styles.label}>{industryCopy.projectNameLabel}</label>
                <input
                  type="text"
                  className={styles.input}
                  value={proj.name}
                  placeholder={industryCopy.projectNamePlaceholder}
                  onChange={(e) => updateProject(proj.id, { name: e.target.value })}
                />
              </div>

              <div className={styles.fieldGroup}>
                <label className={styles.label}>{t('url')}</label>
                <input
                  type="text"
                  className={styles.input}
                  value={proj.url || ''}
                  placeholder={t('urlPlaceholder')}
                  onChange={(e) => updateProject(proj.id, { url: e.target.value })}
                />
              </div>

              <div className={`${styles.fieldGroup} ${styles.fullWidth}`}>
                <label className={styles.label}>{t('description')}</label>
                <input
                  type="text"
                  className={styles.input}
                  value={proj.description || ''}
                  placeholder={t('descriptionPlaceholder')}
                  onChange={(e) => updateProject(proj.id, { description: e.target.value })}
                />
                <WritingFindingChips text={proj.description || ''} field="projectDescription" />
              </div>

              <div className={`${styles.fieldGroup} ${styles.fullWidth}`}>
                <label className={styles.label}>{industryCopy.projectTagsLabel}</label>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <input
                    type="text"
                    className={styles.input}
                    value={currentTechInput}
                    placeholder={industryCopy.projectTagsPlaceholder}
                    onChange={(e) => handleTechChange(proj.id, e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddTech(proj.id);
                      }
                    }}
                  />
                  <button
                    type="button"
                    className="btn btn--secondary"
                    style={{ whiteSpace: 'nowrap' }}
                    onClick={() => handleAddTech(proj.id)}
                  >
                    <Plus size={14} /> {t('addTech')}
                  </button>
                </div>

                <div className={styles.tagList}>
                  {(proj.technologies || []).map((tech, tIdx) => (
                    <span key={tIdx} className={styles.tagPill}>
                      <span>{tech}</span>
                      <button
                        type="button"
                        className={styles.tagPillRemove}
                        onClick={() => handleRemoveTech(proj.id, tech)}
                        title={t('removeTech')}
                      >
                        <X size={12} />
                      </button>
                    </span>
                  ))}
                </div>
              </div>

              <div className={`${styles.fieldGroup} ${styles.fullWidth}`}>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    marginTop: '8px',
                  }}
                >
                  <label className={styles.label}>{t('contributions')}</label>
                  <button
                    type="button"
                    className="btn btn--secondary"
                    style={{ fontSize: '11px', padding: '3px 8px' }}
                    onClick={() => handleAddHighlight(proj.id)}
                  >
                    <Plus size={12} /> {t('addBullet')}
                  </button>
                </div>

                <SortableBulletList
                  className={styles.bulletListWrap}
                  bullets={proj.highlights || []}
                  onReorder={(fromIdx, toIdx) =>
                    reorderEntryHighlights('projects', proj.id, fromIdx, toIdx)
                  }
                  renderBullet={(bullet, bIdx, handleProps) => {
                    const audit = auditBulletPoint(bullet);
                    const isOptimal = audit.hasActionVerb && audit.hasMetric;

                    return (
                      <div
                        style={{
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '6px',
                          marginBottom: '8px',
                        }}
                      >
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
                            value={bullet}
                            placeholder={industryCopy.projectBulletPlaceholder}
                            onChange={(e) =>
                              handleHighlightChange(proj.id, bIdx, e.target.value)
                            }
                          />
                          <button
                            type="button"
                            className={`${styles.iconBtn} ${styles.iconBtnDanger}`}
                            onClick={() => handleRemoveHighlight(proj.id, bIdx)}
                            title={t('removeBullet')}
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>

                        {bullet.length > 5 ? (
                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: '8px',
                              paddingLeft: '24px',
                            }}
                          >
                            <span
                              className={`badge ${
                                isOptimal
                                  ? 'badge--pass'
                                  : audit.hasActionVerb || audit.hasMetric
                                    ? 'badge--review'
                                    : 'badge--neutral'
                              }`}
                              style={{
                                fontSize: '10px',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '4px',
                              }}
                            >
                              {isOptimal ? <CheckCircle2 size={11} /> : <Sparkles size={11} />}
                              {t('xyzFormula', { score: audit.score })}
                            </span>
                            <span style={{ fontSize: '11px', color: 'var(--text-tertiary)' }}>
                              {audit.feedback}
                            </span>
                          </div>
                        ) : null}
                        <WritingFindingChips text={bullet} field="bullet" />
                      </div>
                    );
                  }}
                />
              </div>
            </div>
          </div>
        );
      })}

      <button
        type="button"
        className={styles.addBtn}
        onClick={addProject}
        style={{ marginTop: 'var(--p-sp-8)' }}
      >
        <Plus size={14} /> {t('addAnotherProject')}
      </button>
    </>
  );

  if (embedded) {
    return content;
  }

  return <div className={styles.editorContainer}>{content}</div>;
}
