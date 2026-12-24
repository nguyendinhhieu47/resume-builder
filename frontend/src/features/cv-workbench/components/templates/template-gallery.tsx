'use client';

import { useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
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
import styles from './template-gallery.module.css';
import { TemplateFilter, TemplateSearch } from './template-tools';

/** React Aria comes with the details, so it is not loaded before somebody goes for a template. */
const TemplateDetails = dynamic(() => import('./template-details').then((module) => module.TemplateDetails), {
  ssr: false,
});
const preloadDetails = () => {
  // A failure is no concern here: opening a template asks again.
  import('./template-details').catch(() => {});
};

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
                onIntent={preloadDetails}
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
          <TemplateDetails
            {...details}
            onClose={() => setDetails({ ...details, isOpen: false })}
            openerRef={openerRef}
          />
        ) : null}
      </div>
    </div>
  );
}
