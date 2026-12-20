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
import { useTemplateDisplay } from '../../hooks/use-template-display';
import styles from './template-gallery.module.css';

export interface TemplateGalleryProps {
  variant?: 'public' | 'workspace';
  /** `?category=` the page was opened with, so the first render already shows that group. */
  initialCategory?: string | string[];
}

type FilterCategory = 'all' | TemplateCategory;

const FILTER_CATEGORIES: readonly FilterCategory[] = [
  'all',
  'ats-standard',
  'modern',
  'creative',
  'engineering',
  'executive',
  'photo',
];

const CATEGORY_LABEL_KEYS: Record<FilterCategory, string> = {
  all: 'catAll',
  'ats-standard': 'catAtsStandard',
  modern: 'catModern',
  creative: 'catCreative',
  engineering: 'catEngineering',
  executive: 'catExecutive',
  photo: 'catPhoto',
};

interface CategoryTabItem {
  id: FilterCategory;
  index: string;
  label: string;
  count: number;
}

function StaticTemplatePreview({
  template,
  name,
  large = false,
  priority = false,
  eager = false,
}: {
  template: CvTemplate;
  name: string;
  large?: boolean;
  priority?: boolean;
  eager?: boolean;
}) {
  return (
    <div
      style={
        large
          ? {
              width: '100%',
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
        alt={`${name} resume template preview`}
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

export function TemplateGallery({ variant = 'public', initialCategory }: TemplateGalleryProps) {
  const router = useRouter();
  const t = useTranslations('editorial.templates');
  const [selectedCategory, setSelectedCategory] = useShallowQueryParam('category', {
    defaultValue: 'all',
    allowedValues: FILTER_CATEGORIES,
    initialValue: initialCategory,
  });
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [inspectingTemplate, setInspectingTemplate] = useState<CvTemplate | null>(null);

  const display = useTemplateDisplay();

  const categoryTabs: CategoryTabItem[] = useMemo(
    () =>
      FILTER_CATEGORIES.map((id, idx) => ({
        id,
        index: String(idx).padStart(2, '0'),
        label: t(CATEGORY_LABEL_KEYS[id] as never),
        count:
          id === 'all'
            ? RESUME_TEMPLATES.length
            : RESUME_TEMPLATES.filter((tpl) => tpl.category === id).length,
      })),
    [t]
  );

  // Filter templates
  const filteredTemplates = useMemo(() => {
    return RESUME_TEMPLATES.filter((tpl) => {
      const matchCategory =
        selectedCategory === 'all' ? true : tpl.category === selectedCategory;

      const q = searchQuery.toLowerCase().trim();
      const text = display(tpl);
      const matchSearch =
        !q ||
        text.name.toLowerCase().includes(q) ||
        text.subtitle.toLowerCase().includes(q) ||
        text.description.toLowerCase().includes(q) ||
        text.bestFor.toLowerCase().includes(q) ||
        tpl.name.toLowerCase().includes(q) ||
        tpl.tags.some((tag) => tag.toLowerCase().includes(q));

      return matchCategory && matchSearch;
    });
  }, [selectedCategory, searchQuery, display]);

  const handleSelectTemplate = (templateId: string) => {
    router.push(`/dashboard?template=${encodeURIComponent(templateId)}`);
  };

  const isWorkspace = variant === 'workspace';
  const inspectText = inspectingTemplate ? display(inspectingTemplate) : null;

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
                  name={display(tpl).name}
                  priority={idx < 3}
                  eager={idx < 6}
                />
              </div>
            </div>

            <div className={styles.cardBody}>
              <h2 className={styles.cardTitle}>{display(tpl).name}</h2>
              <div className={styles.cardMeta}>
                <span>{tpl.columns === 1 ? t('oneCol') : t('twoCol')}</span>
                <span className={styles.cardMetaDivider}>·</span>
                <span>
                  {tpl.category === 'photo' && tpl.atsSafe
                    ? t('atsReadable')
                    : t('atsVerified', { score: tpl.atsScore })}
                </span>
              </div>
            </div>
          </article>
        ))}
      </main>

      {/* ── Quick Inspect Modal ─────────────────────────────────── */}
      {inspectingTemplate && inspectText && (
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
                <span>{inspectText.name}</span>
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
                <StaticTemplatePreview template={inspectingTemplate} name={inspectText.name} large />
              </div>

              <div className={styles.modalInfoSide}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
                  <span className={styles.modalStatusBadge}>
                    {inspectingTemplate.category === 'photo' && inspectingTemplate.atsSafe
                      ? t('atsReadable')
                      : t('atsVerified', { score: inspectingTemplate.atsScore })}
                  </span>
                  <span style={{ fontSize: '12px', color: 'var(--text-tertiary)' }}>
                    {inspectingTemplate.columns === 1 ? t('oneCol') : t('twoColHybrid')}
                  </span>
                </div>

                <h3 style={{ fontSize: '22px', fontWeight: 700, margin: '0 0 6px 0', color: 'var(--text-primary)' }}>
                  {inspectText.name}
                </h3>
                <div style={{ fontSize: '13px', color: 'var(--text-secondary)', marginBottom: '16px' }}>
                  {inspectText.subtitle}
                </div>

                <p style={{ fontSize: '14px', color: 'var(--text-secondary)', lineHeight: 1.6, margin: '0 0 20px 0' }}>
                  {inspectText.description}
                </p>

                <div className={styles.bestForBlock}>
                  <div className={styles.bestForLabel}>{t('targetRoles')}</div>
                  <div className={styles.bestForText}>{inspectText.bestFor}</div>
                </div>

                <ul className={styles.featureList}>
                  {inspectText.features.map((feat, fIdx) => (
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
