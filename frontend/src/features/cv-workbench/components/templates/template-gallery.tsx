/**
 * @file template-gallery.tsx
 * @description Tactile Schematic CV Template Selection Gallery page component.
 * Strictly adheres to project design system: Crosshair Grid, 0px border-radius,
 * 1px borders, JetBrains Mono uppercase telemetry, and Instrument Serif italic accents.
 */

'use client';

import React, { useState, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import {
  Search,
  X,
  ChevronRight,
} from 'lucide-react';
import { PillTabs } from '@/components/pill-tabs';
import { useLiveTemplateThumbnail } from '@/lib/pdf-engine/pdf-thumbnail';
import { SAMPLE_CV_DATA } from '../../lib/sample-data';
import { RESUME_TEMPLATES, type CvTemplate } from '../../lib/templates';
import styles from './template-gallery.module.css';

type FilterCategory = 'all' | 'ats-standard' | 'engineering' | 'executive' | 'modern';

interface CategoryTabItem {
  id: FilterCategory;
  index: string;
  label: string;
  count: number;
}

const CATEGORY_TABS: CategoryTabItem[] = [
  { id: 'all', index: '00', label: 'All', count: 6 },
  { id: 'ats-standard', index: '01', label: 'ATS Standard', count: 1 },
  { id: 'engineering', index: '02', label: 'Engineering', count: 3 },
  { id: 'executive', index: '03', label: 'Executive', count: 1 },
  { id: 'modern', index: '04', label: 'Modern', count: 1 },
];

/**
 * Architectural schematic thumbnail rendering the exact visual layout of each resume format
 */
function SchematicResumeBlueprint({ template }: { template: CvTemplate }) {
  if (template.id === 'terminal-noir') {
    return (
      <div
        className={styles.schematicSheet}
        style={{
          backgroundColor: '#0a0f18',
          color: '#10b981',
          fontFamily: "'JetBrains Mono', monospace",
          borderColor: '#10b981',
        }}
      >
        <div style={{ borderBottom: '1px solid rgba(16, 185, 129, 0.4)', paddingBottom: '3px', marginBottom: '4px' }}>
          <div style={{ fontSize: '5.5px', fontWeight: 700 }}>&gt; ALEX MERCER</div>
          <div style={{ fontSize: '3.5px', color: '#6ee7b7' }}>{`// systems_architect · staff_sre`}</div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
          <div style={{ fontSize: '4.5px', color: '#34d399', fontWeight: 700 }}>## [01] EXPERIENCE</div>
          <div style={{ height: '2px', width: '85%', backgroundColor: '#10b981', opacity: 0.7 }} />
          <div style={{ height: '2px', width: '95%', backgroundColor: '#10b981', opacity: 0.4 }} />
          <div style={{ height: '2px', width: '70%', backgroundColor: '#10b981', opacity: 0.4 }} />
          <div style={{ fontSize: '4.5px', color: '#34d399', fontWeight: 700, marginTop: '2px' }}>## [02] COMPETENCIES</div>
          <div style={{ height: '2px', width: '80%', backgroundColor: '#10b981', opacity: 0.7 }} />
          <div style={{ height: '2px', width: '60%', backgroundColor: '#10b981', opacity: 0.4 }} />
        </div>
      </div>
    );
  }

  if (template.id === 'modern-split') {
    return (
      <div
        className={styles.schematicSheet}
        style={{
          display: 'grid',
          gridTemplateColumns: '48px 1fr',
          gap: '6px',
          padding: '8px',
          fontFamily: "'Inter', sans-serif",
        }}
      >
        {/* Left Column Sidebar */}
        <div style={{ backgroundColor: '#f1f5f9', padding: '4px', display: 'flex', flexDirection: 'column', gap: '3px', borderRight: '1px solid #cbd5e1' }}>
          <div style={{ fontSize: '4.5px', fontWeight: 700, color: '#1e293b' }}>ALEX MERCER</div>
          <div style={{ height: '1.5px', backgroundColor: '#94a3b8', width: '100%' }} />
          <div style={{ height: '1.5px', backgroundColor: '#cbd5e1', width: '80%' }} />
          <div style={{ fontSize: '4px', fontWeight: 700, marginTop: '4px', color: '#4f46e5' }}>CREDENTIALS</div>
          <div style={{ height: '1.5px', backgroundColor: '#a5b4fc', width: '90%' }} />
          <div style={{ height: '1.5px', backgroundColor: '#a5b4fc', width: '75%' }} />
          <div style={{ height: '1.5px', backgroundColor: '#a5b4fc', width: '85%' }} />
        </div>
        {/* Right Main Column */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
          <div style={{ fontSize: '5px', fontWeight: 700, color: '#1e293b' }}>WORK EXPERIENCE</div>
          <div style={{ height: '2px', backgroundColor: '#64748b', width: '100%' }} />
          <div style={{ height: '2px', backgroundColor: '#cbd5e1', width: '90%' }} />
          <div style={{ height: '2px', backgroundColor: '#cbd5e1', width: '95%' }} />
          <div style={{ fontSize: '5px', fontWeight: 700, color: '#1e293b', marginTop: '3px' }}>SYSTEMS PROJECTS</div>
          <div style={{ height: '2px', backgroundColor: '#cbd5e1', width: '85%' }} />
        </div>
      </div>
    );
  }

  if (template.id === 'executive-serif') {
    return (
      <div className={styles.schematicSheet} style={{ fontFamily: 'Georgia, serif' }}>
        <div style={{ textAlign: 'center', borderBottom: '2px double #4c1d95', paddingBottom: '4px', marginBottom: '4px' }}>
          <div style={{ fontSize: '6px', fontWeight: 700, letterSpacing: '0.1em', color: '#3b0764' }}>ALEX MERCER</div>
          <div style={{ fontSize: '3.5px', color: '#6b7280', fontStyle: 'italic' }}>Executive Director of Engineering</div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
          <div style={{ fontSize: '4.5px', fontWeight: 700, textAlign: 'center', color: '#4c1d95', borderBottom: '0.5px solid #e9d5ff' }}>EXECUTIVE PROFILE</div>
          <div style={{ height: '2px', backgroundColor: '#cbd5e1', width: '100%' }} />
          <div style={{ height: '2px', backgroundColor: '#cbd5e1', width: '90%' }} />
          <div style={{ fontSize: '4.5px', fontWeight: 700, textAlign: 'center', color: '#4c1d95', borderBottom: '0.5px solid #e9d5ff', marginTop: '2px' }}>ORGANIZATIONAL LEADERSHIP</div>
          <div style={{ height: '2px', backgroundColor: '#cbd5e1', width: '95%' }} />
        </div>
      </div>
    );
  }

  if (template.id === 'compact-dense') {
    return (
      <div className={styles.schematicSheet} style={{ padding: '6px', fontSize: '3.5px', fontFamily: "'Inter', sans-serif" }}>
        <div style={{ borderBottom: '1.5px solid #000', paddingBottom: '2px', marginBottom: '3px', display: 'flex', justifyContent: 'space-between' }}>
          <span style={{ fontSize: '5.5px', fontWeight: 700 }}>ALEX MERCER</span>
          <span style={{ fontSize: '3.5px', color: '#4b5563' }}>SAN FRANCISCO · 10+ YRS</span>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
          <div style={{ fontSize: '4px', fontWeight: 700, color: '#9a3412' }}>CAREER PROGRESSION (HIGH DENSITY)</div>
          <div style={{ height: '1.5px', backgroundColor: '#64748b', width: '100%' }} />
          <div style={{ height: '1.5px', backgroundColor: '#cbd5e1', width: '100%' }} />
          <div style={{ height: '1.5px', backgroundColor: '#cbd5e1', width: '95%' }} />
          <div style={{ height: '1.5px', backgroundColor: '#cbd5e1', width: '90%' }} />
          <div style={{ fontSize: '4px', fontWeight: 700, color: '#9a3412', marginTop: '2px' }}>TECHNICAL COMPETENCIES MATRIX</div>
          <div style={{ display: 'flex', gap: '2px' }}>
            <span style={{ width: '25%', height: '1.5px', backgroundColor: '#ea580c' }} />
            <span style={{ width: '25%', height: '1.5px', backgroundColor: '#ea580c' }} />
            <span style={{ width: '25%', height: '1.5px', backgroundColor: '#ea580c' }} />
          </div>
        </div>
      </div>
    );
  }

  if (template.id === 'tech-minimal') {
    return (
      <div className={styles.schematicSheet} style={{ fontFamily: "'Inter', sans-serif" }}>
        <div style={{ borderLeft: '2.5px solid #0284c7', paddingLeft: '4px', marginBottom: '4px' }}>
          <div style={{ fontSize: '6px', fontWeight: 700, color: '#0f172a' }}>Alex Mercer</div>
          <div style={{ fontSize: '3.5px', color: '#0369a1' }}>Principal Systems Architect</div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
          <div style={{ fontSize: '4.5px', fontWeight: 700, color: '#0369a1', borderBottom: '1px solid #bae6fd' }}>WORK EXPERIENCE</div>
          <div style={{ height: '2px', backgroundColor: '#38bdf8', width: '35%' }} />
          <div style={{ height: '2px', backgroundColor: '#cbd5e1', width: '95%' }} />
          <div style={{ height: '2px', backgroundColor: '#cbd5e1', width: '85%' }} />
          <div style={{ fontSize: '4.5px', fontWeight: 700, color: '#0369a1', borderBottom: '1px solid #bae6fd', marginTop: '2px' }}>KEY ARCHITECTURAL PROJECTS</div>
          <div style={{ height: '2px', backgroundColor: '#cbd5e1', width: '90%' }} />
        </div>
      </div>
    );
  }

  // Default: Harvard ATS Clean
  return (
    <div className={styles.schematicSheet} style={{ fontFamily: "'Times New Roman', serif" }}>
      <div style={{ textAlign: 'center', borderBottom: '1.5px solid #111827', paddingBottom: '3px', marginBottom: '4px' }}>
        <div style={{ fontSize: '6px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em' }}>ALEX MERCER</div>
        <div style={{ fontSize: '3.5px', color: '#4b5563' }}>San Francisco, CA • alex.mercer@dev • (555) 019-2834</div>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
        <div style={{ fontSize: '4.5px', fontWeight: 700, textTransform: 'uppercase', borderBottom: '1px solid #111827', paddingBottom: '1px' }}>
          EDUCATION
        </div>
        <div style={{ height: '2px', backgroundColor: '#94a3b8', width: '95%' }} />
        <div style={{ fontSize: '4.5px', fontWeight: 700, textTransform: 'uppercase', borderBottom: '1px solid #111827', paddingBottom: '1px', marginTop: '2px' }}>
          WORK EXPERIENCE
        </div>
        <div style={{ height: '2px', backgroundColor: '#94a3b8', width: '100%' }} />
        <div style={{ height: '2px', backgroundColor: '#cbd5e1', width: '85%' }} />
        <div style={{ height: '2px', backgroundColor: '#cbd5e1', width: '95%' }} />
        <div style={{ fontSize: '4.5px', fontWeight: 700, textTransform: 'uppercase', borderBottom: '1px solid #111827', paddingBottom: '1px', marginTop: '2px' }}>
          TECHNICAL SKILLS
        </div>
        <div style={{ height: '2px', backgroundColor: '#cbd5e1', width: '90%' }} />
      </div>
    </div>
  );
}

function LiveCatalogPreview({ template, large = false }: { template: CvTemplate; large?: boolean }) {
  const { dataUrl } = useLiveTemplateThumbnail(SAMPLE_CV_DATA, template.id, {
    templateName: template.name,
  });

  if (dataUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={dataUrl}
        alt={`${template.name} preview`}
        style={{
          width: large ? '310px' : '180px',
          height: 'auto',
          borderRadius: '6px',
          boxShadow: '0 10px 28px rgba(0, 0, 0, 0.45)',
          display: 'block',
        }}
      />
    );
  }
  return <SchematicResumeBlueprint template={template} />;
}

export function TemplateGallery() {
  const router = useRouter();
  const t = useTranslations('editorial.templates');
  const [selectedCategory, setSelectedCategory] = useState<FilterCategory>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [inspectingTemplate, setInspectingTemplate] = useState<CvTemplate | null>(null);

  // Filter templates
  const filteredTemplates = useMemo(() => {
    return RESUME_TEMPLATES.filter((tpl) => {
      const matchCategory =
        selectedCategory === 'all' ? true : tpl.category === selectedCategory;

      const q = searchQuery.toLowerCase().trim();
      const matchSearch =
        !q ||
        tpl.name.toLowerCase().includes(q) ||
        tpl.subtitle.toLowerCase().includes(q) ||
        tpl.description.toLowerCase().includes(q) ||
        tpl.bestFor.toLowerCase().includes(q) ||
        tpl.tags.some((t) => t.toLowerCase().includes(q));

      return matchCategory && matchSearch;
    });
  }, [selectedCategory, searchQuery]);

  const handleSelectTemplate = (templateId: string) => {
    router.push(`/cv-builder?template=${templateId}`);
  };

  return (
    <div className={styles.galleryPage}>
      {/* ── Hero Section ────────────────────────────────────────── */}
      <header className={styles.heroSection}>
        <div className={styles.heroContent}>
          <h1 className={styles.heroTitle}>
            {t('heroTitle')} {t('heroTitleAccent')}
          </h1>
          <p className={styles.heroDesc}>{t('heroDesc')}</p>
        </div>
      </header>

      {/* ── Category Pills & Search Bar ─────────────────────────── */}
      <div className={styles.toolbarWrap}>
        <div className={styles.filterBar}>
          <PillTabs
            items={CATEGORY_TABS}
            value={selectedCategory}
            onChange={setSelectedCategory}
            ariaLabel="Template categories"
          />

          <label className={styles.searchWrap}>
            <Search size={15} className={styles.searchIcon} aria-hidden="true" />
            <input
              type="text"
              className={styles.searchInput}
              placeholder={t('searchPlaceholder')}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            {searchQuery && (
              <button
                type="button"
                className={styles.searchClear}
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
              >
                <X size={13} />
              </button>
            )}
          </label>
        </div>

        <div className={styles.countLine}>
          Showing <strong>{filteredTemplates.length}</strong> of <strong>{RESUME_TEMPLATES.length}</strong> templates
        </div>
      </div>

      {/* ── Clean 3-Column Editorial Grid ───────────────────────── */}
      <main className={styles.templatesGrid}>
        {filteredTemplates.map((tpl) => (
          <article
            key={tpl.id}
            className={styles.templateCard}
            onClick={() => setInspectingTemplate(tpl)}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                setInspectingTemplate(tpl);
              }
            }}
          >
            <div className={styles.cardMedia}>
              <div className={styles.schematicCanvas}>
                <LiveCatalogPreview template={tpl} />
              </div>
            </div>

            <div className={styles.cardBody}>
              <h2 className={styles.cardTitle}>{tpl.name}</h2>
              <p className={styles.cardDesc}>{tpl.description}</p>
              <div className={styles.cardMeta}>
                <span className={styles.cardMetaCat}>{tpl.badge}</span>
                <span className={styles.cardMetaDivider}>·</span>
                <span>{tpl.columns === 1 ? '1-Column' : '2-Column'}</span>
                <span className={styles.cardMetaDivider}>·</span>
                <span>{tpl.atsScore}% ATS</span>
              </div>
            </div>
          </article>
        ))}
      </main>

      {/* ── Quick Inspect Modal ─────────────────────────────────── */}
      {inspectingTemplate && (
        <div
          className={styles.modalBackdrop}
          onClick={() => setInspectingTemplate(null)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className={styles.modalFrame}
            onClick={(e) => e.stopPropagation()}
          >
            <div className={styles.modalHeaderBar}>
              <div className={styles.modalTitleGroup}>
                <span>{inspectingTemplate.name}</span>
              </div>

              <button
                type="button"
                className={styles.modalCloseBtn}
                onClick={() => setInspectingTemplate(null)}
              >
                Close
              </button>
            </div>

            <div className={styles.modalBody}>
              <div className={styles.modalPreviewSide}>
                <LiveCatalogPreview template={inspectingTemplate} large />
              </div>

              <div className={styles.modalInfoSide}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
                  <span className={styles.modalStatusBadge}>
                    {inspectingTemplate.atsScore}% ATS Verified
                  </span>
                  <span style={{ fontSize: '12px', color: 'var(--text-tertiary)' }}>
                    {inspectingTemplate.columns === 1 ? '1-Column' : '2-Column Hybrid'}
                  </span>
                </div>

                <h3 style={{ fontSize: '22px', fontWeight: 700, margin: '0 0 6px 0', color: 'var(--text-primary)' }}>
                  {inspectingTemplate.name}
                </h3>
                <div style={{ fontSize: '13px', color: 'var(--text-secondary)', marginBottom: '16px' }}>
                  {inspectingTemplate.subtitle}
                </div>

                <p style={{ fontSize: '14px', color: 'var(--text-secondary)', lineHeight: 1.6, margin: '0 0 20px 0' }}>
                  {inspectingTemplate.description}
                </p>

                <div className={styles.bestForBlock}>
                  <div className={styles.bestForLabel}>{t('targetRoles')}</div>
                  <div className={styles.bestForText}>{inspectingTemplate.bestFor}</div>
                </div>

                <ul className={styles.featureList}>
                  {inspectingTemplate.features.map((feat, fIdx) => (
                    <li key={fIdx} className={styles.featureItem}>
                      <span className={styles.featureSquare} />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            <div className={styles.modalActions}>
              <button
                type="button"
                className="btn btn--secondary"
                onClick={() => setInspectingTemplate(null)}
              >
                Cancel
              </button>

              <button
                type="button"
                className="btn btn--primary"
                onClick={() => handleSelectTemplate(inspectingTemplate.id)}
              >
                <span>{t('useTemplateAndCreate')}</span>
                <ChevronRight size={14} />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
