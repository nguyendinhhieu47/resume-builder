/**
 * @file template-picker-panel.tsx
 * @description In-workbench CV Template Selector panel with real-time reactive design switching.
 * Layout sits on the left pane of the CV Workbench, side-by-side with the live A4 preview canvas.
 */

'use client';

import React, { useState, useMemo, useRef, useEffect } from 'react';
import { useTranslations } from 'next-intl';
import {
  Check,
  ChevronDown,
  LayoutTemplate,
  Briefcase,
} from 'lucide-react';
import type { CvDetail } from '@/contracts/cv.contract';
import { useLiveTemplateThumbnail } from '@/lib/pdf-engine/pdf-thumbnail';
import type { ResumePdfLabels } from '@/lib/pdf-engine/resume-pdf-document';
import type { UseCvBuilderReturn } from '../../hooks/use-cv-builder';
import { RESUME_TEMPLATES, type CvTemplate, type TemplateIndustry } from '../../lib/templates';
import styles from './template-picker-panel.module.css';

interface TemplatePickerPanelProps {
  builder: UseCvBuilderReturn;
}

/**
 * Miniature schematic thumbnail for template card
 */
function MiniTemplateMockup({ template }: { template: CvTemplate }) {
  if (template.id === 'terminal-noir') {
    return (
      <div
        className={styles.miniSheet}
        style={{
          backgroundColor: '#0a0f18',
          color: '#10b981',
          fontFamily: "'JetBrains Mono', monospace",
          borderColor: '#10b981',
        }}
      >
        <div style={{ borderBottom: '1px solid rgba(16, 185, 129, 0.4)', paddingBottom: '2px', marginBottom: '3px' }}>
          <div style={{ fontSize: '4.5px', fontWeight: 700 }}>&gt; ALEX MERCER</div>
          <div style={{ fontSize: '3px', color: '#6ee7b7' }}>{`// systems_architect`}</div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
          <div style={{ fontSize: '3.5px', color: '#34d399', fontWeight: 700 }}>## [01] EXPERIENCE</div>
          <div style={{ height: '1.5px', width: '85%', backgroundColor: '#10b981', opacity: 0.7 }} />
          <div style={{ height: '1.5px', width: '95%', backgroundColor: '#10b981', opacity: 0.4 }} />
          <div style={{ fontSize: '3.5px', color: '#34d399', fontWeight: 700, marginTop: '2px' }}>## [02] SKILLS</div>
          <div style={{ height: '1.5px', width: '70%', backgroundColor: '#10b981', opacity: 0.7 }} />
        </div>
      </div>
    );
  }

  if (template.columns === 2) {
    return (
      <div
        className={styles.miniSheet}
        style={{
          display: 'grid',
          gridTemplateColumns: '32px 1fr',
          gap: '4px',
          padding: '6px',
          fontFamily: "'Inter', sans-serif",
        }}
      >
        {/* Left Column Sidebar */}
        <div style={{ backgroundColor: '#f1f5f9', padding: '3px', display: 'flex', flexDirection: 'column', gap: '2px', borderRight: '1px solid #cbd5e1' }}>
          <div style={{ fontSize: '3.5px', fontWeight: 700, color: '#1e293b' }}>A. MERCER</div>
          <div style={{ height: '1px', backgroundColor: '#94a3b8', width: '100%' }} />
          <div style={{ height: '1px', backgroundColor: '#cbd5e1', width: '80%' }} />
          <div style={{ fontSize: '3px', fontWeight: 700, marginTop: '2px', color: template.themeColor }}>SKILLS</div>
          <div style={{ height: '1px', backgroundColor: '#cbd5e1', width: '90%' }} />
          <div style={{ height: '1px', backgroundColor: '#cbd5e1', width: '70%' }} />
        </div>
        {/* Right Main Column */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
          <div style={{ fontSize: '4px', fontWeight: 700, color: '#1e293b' }}>EXPERIENCE</div>
          <div style={{ height: '1.5px', backgroundColor: '#64748b', width: '100%' }} />
          <div style={{ height: '1.5px', backgroundColor: '#cbd5e1', width: '90%' }} />
          <div style={{ fontSize: '4px', fontWeight: 700, color: '#1e293b', marginTop: '2px' }}>PROJECTS</div>
          <div style={{ height: '1.5px', backgroundColor: '#cbd5e1', width: '85%' }} />
        </div>
      </div>
    );
  }

  if (template.id === 'executive-serif') {
    return (
      <div className={styles.miniSheet} style={{ fontFamily: 'Georgia, serif' }}>
        <div style={{ textAlign: 'center', borderBottom: '1.5px double #7c3aed', paddingBottom: '2px', marginBottom: '3px' }}>
          <div style={{ fontSize: '5px', fontWeight: 700, letterSpacing: '0.08em', color: '#3b0764' }}>ALEX MERCER</div>
          <div style={{ fontSize: '3px', color: '#6b7280', fontStyle: 'italic' }}>Executive Director</div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
          <div style={{ fontSize: '3.5px', fontWeight: 700, textAlign: 'center', color: '#4c1d95', borderBottom: '0.5px solid #e9d5ff' }}>EXECUTIVE PROFILE</div>
          <div style={{ height: '1.5px', backgroundColor: '#cbd5e1', width: '100%' }} />
          <div style={{ height: '1.5px', backgroundColor: '#cbd5e1', width: '90%' }} />
          <div style={{ fontSize: '3.5px', fontWeight: 700, textAlign: 'center', color: '#4c1d95', borderBottom: '0.5px solid #e9d5ff', marginTop: '2px' }}>LEADERSHIP IMPACT</div>
          <div style={{ height: '1.5px', backgroundColor: '#cbd5e1', width: '95%' }} />
        </div>
      </div>
    );
  }

  if (template.id === 'compact-dense') {
    return (
      <div className={styles.miniSheet} style={{ padding: '4px', fontSize: '3px', fontFamily: "'Inter', sans-serif" }}>
        <div style={{ borderBottom: '1px solid #000', paddingBottom: '1px', marginBottom: '2px', display: 'flex', justifyContent: 'space-between' }}>
          <span style={{ fontSize: '4.5px', fontWeight: 700 }}>ALEX MERCER</span>
          <span style={{ fontSize: '3px', color: '#4b5563' }}>SF, CA</span>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5px' }}>
          <div style={{ fontSize: '3.5px', fontWeight: 700, color: '#9a3412' }}>EXPERIENCE (HIGH DENSITY)</div>
          <div style={{ height: '1px', backgroundColor: '#64748b', width: '100%' }} />
          <div style={{ height: '1px', backgroundColor: '#cbd5e1', width: '100%' }} />
          <div style={{ height: '1px', backgroundColor: '#cbd5e1', width: '95%' }} />
          <div style={{ fontSize: '3.5px', fontWeight: 700, color: '#9a3412', marginTop: '1px' }}>SKILLS MATRIX</div>
          <div style={{ display: 'flex', gap: '1px' }}>
            <span style={{ width: '30%', height: '1px', backgroundColor: '#ea580c' }} />
            <span style={{ width: '30%', height: '1px', backgroundColor: '#ea580c' }} />
            <span style={{ width: '30%', height: '1px', backgroundColor: '#ea580c' }} />
          </div>
        </div>
      </div>
    );
  }

  if (template.id === 'tech-minimal') {
    return (
      <div className={styles.miniSheet} style={{ fontFamily: "'Inter', sans-serif" }}>
        <div style={{ borderLeft: '2px solid #0284c7', paddingLeft: '3px', marginBottom: '3px' }}>
          <div style={{ fontSize: '5px', fontWeight: 700, color: '#0f172a' }}>Alex Mercer</div>
          <div style={{ fontSize: '3px', color: '#0369a1' }}>Principal Architect</div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
          <div style={{ fontSize: '3.5px', fontWeight: 700, color: '#0369a1', borderBottom: '0.5px solid #bae6fd' }}>WORK EXPERIENCE</div>
          <div style={{ height: '1.5px', backgroundColor: '#38bdf8', width: '35%' }} />
          <div style={{ height: '1.5px', backgroundColor: '#cbd5e1', width: '95%' }} />
          <div style={{ fontSize: '3.5px', fontWeight: 700, color: '#0369a1', borderBottom: '0.5px solid #bae6fd', marginTop: '1px' }}>PROJECTS</div>
          <div style={{ height: '1.5px', backgroundColor: '#cbd5e1', width: '90%' }} />
        </div>
      </div>
    );
  }

  // Default: Harvard ATS Clean / Single Column Serif
  return (
    <div className={styles.miniSheet} style={{ fontFamily: "'Times New Roman', serif" }}>
      <div style={{ textAlign: 'center', borderBottom: '1px solid #111827', paddingBottom: '2px', marginBottom: '3px' }}>
        <div style={{ fontSize: '5px', fontWeight: 700, textTransform: 'uppercase' }}>ALEX MERCER</div>
        <div style={{ fontSize: '3px', color: '#4b5563' }}>San Francisco, CA • (555) 019-2834</div>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
        <div style={{ fontSize: '3.5px', fontWeight: 700, textTransform: 'uppercase', borderBottom: '0.5px solid #111827', paddingBottom: '0.5px' }}>
          EDUCATION
        </div>
        <div style={{ height: '1.5px', backgroundColor: '#94a3b8', width: '95%' }} />
        <div style={{ fontSize: '3.5px', fontWeight: 700, textTransform: 'uppercase', borderBottom: '0.5px solid #111827', paddingBottom: '0.5px', marginTop: '1px' }}>
          WORK EXPERIENCE
        </div>
        <div style={{ height: '1.5px', backgroundColor: '#94a3b8', width: '100%' }} />
        <div style={{ height: '1.5px', backgroundColor: '#cbd5e1', width: '85%' }} />
        <div style={{ fontSize: '3.5px', fontWeight: 700, textTransform: 'uppercase', borderBottom: '0.5px solid #111827', paddingBottom: '0.5px', marginTop: '1px' }}>
          TECHNICAL SKILLS
        </div>
        <div style={{ height: '1.5px', backgroundColor: '#cbd5e1', width: '90%' }} />
      </div>
    </div>
  );
}

function LiveTemplateCardThumbnail({
  cv,
  template,
  labels,
}: {
  cv: CvDetail;
  template: CvTemplate;
  labels: ResumePdfLabels;
}) {
  const { dataUrl, loading } = useLiveTemplateThumbnail(cv, template.id, {
    ...labels,
    templateName: template.name,
  });

  return (
    <>
      {dataUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={dataUrl}
          alt={`${template.name} live preview`}
          className={styles.cardImage}
        />
      ) : (
        <MiniTemplateMockup template={template} />
      )}
      {loading && <span className={styles.thumbLoadingOverlay}>Rendering...</span>}
    </>
  );
}

export function TemplatePickerPanel({ builder }: TemplatePickerPanelProps) {
  const { cv, setTemplate, setHoveredTemplateId } = builder;
  const t = useTranslations('workbench.templatePicker');
  const tSections = useTranslations('workbench.sections');
  const tExperience = useTranslations('workbench.experience');
  const tCanvas = useTranslations('workbench.canvas');

  const pdfLabels = useMemo<ResumePdfLabels>(
    () => ({
      summary: tSections('basics'),
      experience: tSections('experience'),
      education: tSections('education'),
      skills: tSections('skills'),
      projects: tSections('projects'),
      certifications: tSections('certifications'),
      awards: tSections('awards'),
      volunteer: tSections('volunteer'),
      interests: tSections('interests'),
      references: tSections('references'),
      present: tExperience('present'),
      technologies: tCanvas('technologies'),
      confidentialResume: tCanvas('confidentialResume'),
      curriculumVitae: tCanvas('curriculumVitae'),
    }),
    [tSections, tExperience, tCanvas]
  );
  const [columnFilter, setColumnFilter] = useState<'all' | 1 | 2>('all');
  const [industryFilter, setIndustryFilter] = useState<TemplateIndustry>('all');
  const [isIndustryMenuOpen, setIsIndustryMenuOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const industryOptions = useMemo(() => [
    { id: 'all' as TemplateIndustry, label: t('industries.all') },
    { id: 'engineering' as TemplateIndustry, label: t('industries.engineering') },
    { id: 'executive' as TemplateIndustry, label: t('industries.executive') },
    { id: 'finance' as TemplateIndustry, label: t('industries.finance') },
    { id: 'creative' as TemplateIndustry, label: t('industries.creative') },
  ], [t]);

  // Close dropdown on outside click
  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsIndustryMenuOpen(false);
      }
    };
    if (isIndustryMenuOpen) {
      document.addEventListener('mousedown', handleOutsideClick);
    }
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [isIndustryMenuOpen]);

  // Filter templates
  const filteredTemplates = useMemo(() => {
    return RESUME_TEMPLATES.filter((tpl) => {
      const matchCol = columnFilter === 'all' ? true : tpl.columns === columnFilter;
      const matchInd = industryFilter === 'all' ? true : tpl.industry === industryFilter;
      return matchCol && matchInd;
    });
  }, [columnFilter, industryFilter]);

  const activeTemplate = useMemo(() => {
    return RESUME_TEMPLATES.find((t) => t.id === cv.templateId) || RESUME_TEMPLATES[0];
  }, [cv.templateId]);

  const selectedIndustryLabel = useMemo(() => {
    const found = industryOptions.find((opt) => opt.id === industryFilter);
    return found ? found.label : t('industries.all');
  }, [industryFilter, industryOptions, t]);

  return (
    <div className={styles.panelRoot}>
      {/* ── Panel Header ────────────────────────────────────────── */}
      <div className={styles.panelHeader}>
        <div className={styles.panelHeaderTop}>
          <h2 className={styles.panelTitle}>
            <LayoutTemplate size={16} />
            <span>{t('title')}</span>
          </h2>

          <div className={styles.activeTemplateBadge}>
            <span className={styles.activeDot} />
            <span>{t('active', { name: activeTemplate.name })}</span>
          </div>
        </div>
      </div>

      {/* ── Filter Toolbar ──────────────────────────────────────── */}
      <div className={styles.filterToolbar}>
        {/* Column Filter Badges (All, 1 Column, 2 Columns) */}
        <div className={styles.columnFilterGroup}>
          <button
            type="button"
            className={`${styles.columnBadgeBtn} ${columnFilter === 'all' ? styles.columnBadgeBtnActive : ''}`}
            onClick={() => setColumnFilter('all')}
          >
            {t('filterAll', { count: RESUME_TEMPLATES.length })}
          </button>
          <button
            type="button"
            className={`${styles.columnBadgeBtn} ${columnFilter === 1 ? styles.columnBadgeBtnActive : ''}`}
            onClick={() => setColumnFilter(1)}
          >
            {t('filter1Col')}
          </button>
          <button
            type="button"
            className={`${styles.columnBadgeBtn} ${columnFilter === 2 ? styles.columnBadgeBtnActive : ''}`}
            onClick={() => setColumnFilter(2)}
          >
            {t('filter2Col')}
          </button>
        </div>

        {/* Industry Dropdown */}
        <div className={styles.industryDropdownWrap} ref={dropdownRef}>
          <button
            type="button"
            className={styles.industryDropdownBtn}
            onClick={() => setIsIndustryMenuOpen((prev) => !prev)}
            aria-expanded={isIndustryMenuOpen}
            aria-haspopup="listbox"
          >
            <Briefcase size={12} />
            <span>{t('industryPrefix', { label: selectedIndustryLabel })}</span>
            <ChevronDown size={11} />
          </button>

          {isIndustryMenuOpen && (
            <div className={styles.industryMenu} role="listbox">
              {industryOptions.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  role="option"
                  aria-selected={industryFilter === opt.id}
                  className={`${styles.industryMenuItem} ${industryFilter === opt.id ? styles.industryMenuItemActive : ''}`}
                  onClick={() => {
                    setIndustryFilter(opt.id);
                    setIsIndustryMenuOpen(false);
                  }}
                >
                  <span>{opt.label}</span>
                  {industryFilter === opt.id && <Check size={12} style={{ color: 'var(--signal-accent)' }} />}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* ── Cards Grid ──────────────────────────────────────────── */}
      <div className={styles.gridScrollArea}>
        <div className={styles.cardsGrid}>
          {filteredTemplates.map((tpl) => {
            const isSelected = cv.templateId === tpl.id;
            return (
              <button
                key={tpl.id}
                type="button"
                className={`${styles.card} ${isSelected ? styles.cardActive : ''}`}
                onClick={() => setTemplate(tpl.id)}
                onMouseEnter={() => setHoveredTemplateId(tpl.id)}
                onMouseLeave={() => setHoveredTemplateId(null)}
                onFocus={() => setHoveredTemplateId(tpl.id)}
                onBlur={() => setHoveredTemplateId(null)}
                title={t('selectTemplate', { name: tpl.name })}
              >
                {/* Live PDF Thumbnail rendered from the user's actual CV */}
                <div className={styles.cardThumbnail}>
                  <LiveTemplateCardThumbnail
                    cv={cv}
                    template={tpl}
                    labels={pdfLabels}
                  />

                  {/* Top Right Checkmark when active */}
                  {isSelected && (
                    <span className={styles.activeCheckPill}>
                      <Check size={14} strokeWidth={2.5} />
                    </span>
                  )}

                  {/* Bottom Left Column Badge */}
                  <span className={styles.columnBadgeOnCard}>
                    {tpl.columns === 1 ? t('filter1Col') : t('filter2Col')}
                  </span>
                </div>

                {/* Card Meta: Template Name & Industry */}
                <div className={styles.cardMeta}>
                  <span className={styles.cardName}>{tpl.name}</span>
                  <span className={styles.cardIndustry}>{tpl.industryLabel}</span>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
