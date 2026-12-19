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
import { LazyPreviewImage } from '@/components/lazy-preview-image';
import { useShallowQueryParam } from '@/lib/url-state';
import { RESUME_TEMPLATES, type CvTemplate, type TemplateCategory } from '../../lib/templates';
import styles from './template-gallery.module.css';

export interface TemplateGalleryProps {
  variant?: 'public' | 'workspace';
}

type FilterCategory = 'all' | TemplateCategory;

const FILTER_CATEGORIES: readonly FilterCategory[] = [
  'all',
  'ats-standard',
  'modern',
  'creative',
  'engineering',
  'executive',
];

interface CategoryTabItem {
  id: FilterCategory;
  index: string;
  label: string;
  count: number;
}

function StaticTemplatePreview({
  template,
  large = false,
  priority = false,
  eager = false,
}: {
  template: CvTemplate;
  large?: boolean;
  priority?: boolean;
  eager?: boolean;
}) {
  return (
    <div
      style={
        large
          ? {
              width: '320px',
              maxWidth: '320px',
              aspectRatio: '1 / 1.414',
              borderRadius: '6px',
              overflow: 'hidden',
              boxShadow: '0 10px 28px rgba(0, 0, 0, 0.45)',
              backgroundColor: '#ffffff',
            }
          : {
              width: '100%',
              height: '100%',
              maxWidth: 'none',
              borderRadius: 0,
              overflow: 'hidden',
              boxShadow: 'none',
              backgroundColor: '#ffffff',
            }
      }
    >
      <LazyPreviewImage
        src={template.imageUrl || '/templates/previews/harvard-ats-clean.webp'}
        fallbackSrc="/templates/previews/harvard-ats-clean.webp"
        alt={`${template.name} resume template preview`}
        priority={large || priority}
        eager={large || eager}
        style={{
          objectFit: 'cover',
          objectPosition: 'top',
        }}
      />
    </div>
  );
}

export function TemplateGallery({ variant = 'public' }: TemplateGalleryProps) {
  const router = useRouter();
  const t = useTranslations('editorial.templates');
  const [selectedCategory, setSelectedCategory] = useShallowQueryParam('category', {
    defaultValue: 'all',
    allowedValues: FILTER_CATEGORIES,
  });
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [inspectingTemplate, setInspectingTemplate] = useState<CvTemplate | null>(null);

  const categoryTabs: CategoryTabItem[] = useMemo(
    () => [
      { id: 'all', index: '00', label: t('catAll'), count: RESUME_TEMPLATES.length },
      {
        id: 'ats-standard',
        index: '01',
        label: t('catAtsStandard'),
        count: RESUME_TEMPLATES.filter((tpl) => tpl.category === 'ats-standard').length,
      },
      {
        id: 'modern',
        index: '02',
        label: t('catModern'),
        count: RESUME_TEMPLATES.filter((tpl) => tpl.category === 'modern').length,
      },
      {
        id: 'creative',
        index: '03',
        label: t('catCreative'),
        count: RESUME_TEMPLATES.filter((tpl) => tpl.category === 'creative').length,
      },
      {
        id: 'engineering',
        index: '04',
        label: t('catEngineering'),
        count: RESUME_TEMPLATES.filter((tpl) => tpl.category === 'engineering').length,
      },
      {
        id: 'executive',
        index: '05',
        label: t('catExecutive'),
        count: RESUME_TEMPLATES.filter((tpl) => tpl.category === 'executive').length,
      },
    ],
    [t]
  );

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
    router.push(`/dashboard?template=${encodeURIComponent(templateId)}`);
  };

  const isWorkspace = variant === 'workspace';

  return (
    <div
      className={`${styles.galleryPage} ${isWorkspace ? styles.galleryPageWorkspace : ''}`}
    >
      {isWorkspace ? (
        <header className={styles.workspaceHeader}>
          <h1 className={styles.workspaceTitle}>{t('workspaceTitle')}</h1>
          <p className={styles.workspaceDesc}>{t('workspaceDesc')}</p>
        </header>
      ) : (
        <header className={styles.heroSection}>
          <div className={styles.heroContent}>
            <h1 className={styles.heroTitle}>
              {t('heroTitle')} {t('heroTitleAccent')}
            </h1>
            <p className={styles.heroDesc}>{t('heroDesc')}</p>
          </div>
        </header>
      )}

      {/* ── Category Pills & Search Bar ─────────────────────────── */}
      <div className={styles.toolbarWrap}>
        <div className={styles.filterBar}>
          <PillTabs
            items={categoryTabs}
            value={selectedCategory}
            onChange={setSelectedCategory}
            ariaLabel={t('badge')}
            className={styles.categoryScroller}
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
                aria-label={t('clearSearch')}
              >
                <X size={13} />
              </button>
            )}
          </label>
        </div>

        <div className={styles.countLine}>
          {t('showingCount', {
            visible: filteredTemplates.length,
            total: RESUME_TEMPLATES.length,
          })}
        </div>
      </div>

      {/* ── Clean 3-Column Editorial Grid ───────────────────────── */}
      <main className={styles.templatesGrid}>
        {filteredTemplates.map((tpl, idx) => (
          <article
            key={tpl.id}
            className={`${styles.templateCard} prism-group`}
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
            <div className={`${styles.cardMedia} prism-rim prism-rim--inset`}>
              <div className={styles.schematicCanvas}>
                <StaticTemplatePreview
                  template={tpl}
                  priority={idx < 3}
                  eager={idx < 6}
                />
              </div>
            </div>

            <div className={styles.cardBody}>
              <h2 className={styles.cardTitle}>{tpl.name}</h2>
              <div className={styles.cardMeta}>
                <span>{tpl.columns === 1 ? t('oneCol') : t('twoCol')}</span>
                <span className={styles.cardMetaDivider}>·</span>
                <span>{t('atsVerified', { score: tpl.atsScore })}</span>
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
                {t('close')}
              </button>
            </div>

            <div className={styles.modalBody}>
              <div className={styles.modalPreviewSide}>
                <StaticTemplatePreview template={inspectingTemplate} large />
              </div>

              <div className={styles.modalInfoSide}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
                  <span className={styles.modalStatusBadge}>
                    {t('atsVerified', { score: inspectingTemplate.atsScore })}
                  </span>
                  <span style={{ fontSize: '12px', color: 'var(--text-tertiary)' }}>
                    {inspectingTemplate.columns === 1 ? t('oneCol') : t('twoColHybrid')}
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
                {t('close')}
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
