'use client';

import { lazy, Suspense, useMemo, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { SearchX } from 'lucide-react';

import { NativeButton } from '@/components/native-button';
import { PageHeader } from '@/components/page-header';
import { Shape } from '@/components/shape';
import { cx } from '@/lib/cx';
import { useShallowQueryParam } from '@/lib/url-state';

import { useSearchParam } from '../../hooks/use-search-param';
import { useTemplateText } from '../../hooks/use-template-text';
import { countByStyle } from '../../lib/template-counts';
import { filterTemplates, TEMPLATE_STYLE_FILTERS } from '../../lib/template-filter';
import { RESUME_TEMPLATES, type CvTemplate } from '../../lib/templates';
import { TemplateCard } from './template-card';
import { TemplateDetailsLoading } from './template-details-loading';
import styles from './template-gallery.module.css';
import { TemplateFilter, TemplateSearch } from './template-tools';

/** React Aria comes with the details, so they are not loaded before somebody opens a template. */
const TemplateDetails = lazy(() =>
  import('./template-details').then((module) => ({ default: module.TemplateDetails })),
);

const COUNTS = countByStyle(RESUME_TEMPLATES);
/** About the first screen. */
const EARLY_IMAGES = 4;

export interface TemplateGalleryProps {
  variant?: 'public' | 'workspace';
  /** `?category=` the page was opened with, so the first render already shows that group. */
  initialCategory?: string | string[];
}

/** Every résumé template, to be chosen: on the public site and in the workspace. */
export function TemplateGallery({ variant = 'public', initialCategory }: TemplateGalleryProps) {
  const t = useTranslations('editorial.templates');
  const textOf = useTemplateText();
  const [style, setStyle] = useShallowQueryParam('category', {
    defaultValue: 'all',
    allowedValues: TEMPLATE_STYLE_FILTERS,
    initialValue: initialCategory,
  });
  const [query, setQuery] = useSearchParam('q');
  const [details, setDetails] = useState<{ template: CvTemplate; isOpen: boolean } | null>(null);
  const openerRef = useRef<HTMLButtonElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const shown = useMemo(
    () =>
      filterTemplates(RESUME_TEMPLATES, { columns: 'all', industry: 'all', style, query }, (template) => {
        const { name, bestFor } = textOf(template);
        return [name, bestFor, template.description, template.bestFor];
      }),
    [style, query, textOf],
  );

  const clearSearch = () => {
    setQuery('');
    // The button that was pressed goes away.
    searchRef.current?.focus();
  };

  const closeDetails = () => setDetails((current) => current && { ...current, isOpen: false });

  const isPublic = variant === 'public';

  return (
    <div className={cx(styles.gallery, isPublic && styles.public)}>
      <div className={styles.top}>
        {isPublic ? (
          <header>
            <h1 className={styles.title}>{t('heroTitle')}</h1>
            <p className={styles.lead}>{t('heroDesc')}</p>
          </header>
        ) : (
          <PageHeader title={t('workspaceTitle')} />
        )}
        <TemplateSearch ref={searchRef} value={query} onChange={setQuery} onClear={clearSearch} />
      </div>

      <TemplateFilter value={style} onChange={setStyle} counts={COUNTS} />

      <p className={styles.count} aria-live="polite">
        {t('showingCount', { visible: shown.length, total: RESUME_TEMPLATES.length })}
      </p>

      <div className={styles.columns}>
        {shown.length > 0 ? (
          <ul className={styles.grid}>
            {shown.map((template, index) => (
              <TemplateCard
                key={template.id}
                template={template}
                name={textOf(template).name}
                isOpen={details?.isOpen === true && details.template.id === template.id}
                isEarly={index < EARLY_IMAGES}
                onOpen={(opener) => {
                  openerRef.current = opener;
                  setDetails({ template, isOpen: true });
                }}
              />
            ))}
          </ul>
        ) : (
          <div className={styles.empty}>
            <Shape name="cookie" size={96} className={styles.emptyShape}>
              <SearchX size={36} aria-hidden="true" />
            </Shape>
            <h2 className={styles.emptyTitle}>{t('emptyTitle')}</h2>
            <p>{t('emptyHint')}</p>
            <NativeButton
              variant="tonal"
              onClick={() => {
                setStyle('all');
                clearSearch();
              }}
            >
              {t('showAll')}
            </NativeButton>
          </div>
        )}
        {details ? (
          <Suspense
            fallback={
              details.isOpen ? (
                <TemplateDetailsLoading
                  name={textOf(details.template).name}
                  onClose={() => {
                    closeDetails();
                    openerRef.current?.focus();
                  }}
                />
              ) : null
            }
          >
            <TemplateDetails {...details} onClose={closeDetails} openerRef={openerRef} />
          </Suspense>
        ) : null}
      </div>
    </div>
  );
}
