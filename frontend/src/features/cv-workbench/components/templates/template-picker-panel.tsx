/**
 * @file template-picker-panel.tsx
 * @description The builder's template tool: the gallery's search and style filter, plus columns
 * and industry. Pressing a card chooses the template; hovering or focusing it only previews it
 * on the sheet, which is never saved.
 */

'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';

import { NativeButton } from '@/components/native-button';
import { SegmentedButton } from '@/components/segmented-button';
import { Select } from '@/components/select';

import type { UseCvBuilderReturn } from '../../hooks/use-cv-builder';
import { useTemplateName } from '../../hooks/use-template-name';
import { useTemplateText } from '../../hooks/use-template-text';
import { countByStyle } from '../../lib/template-counts';
import { filterTemplates, type TemplateFilterState } from '../../lib/template-filter';
import { RESUME_TEMPLATES, type TemplateIndustry } from '../../lib/templates';
import { TemplatePickerCard } from './template-picker-card';
import styles from './template-picker-panel.module.css';
import { TemplateFilter, TemplateSearch } from './template-tools';

interface TemplatePickerPanelProps {
  builder: UseCvBuilderReturn;
}

const INDUSTRIES: readonly TemplateIndustry[] = ['all', 'engineering', 'executive', 'finance', 'creative'];
const COUNTS = countByStyle(RESUME_TEMPLATES);
/** About what the panel shows at first. */
const EARLY_IMAGES = 6;

const NO_FILTERS: TemplateFilterState = { columns: 'all', industry: 'all', style: 'all', query: '' };

export function TemplatePickerPanel({ builder }: TemplatePickerPanelProps) {
  const { cv, setTemplate, setHoveredTemplateId } = builder;
  const t = useTranslations('workbench.templatePicker');
  const tGallery = useTranslations('editorial.templates');
  const textOf = useTemplateText();
  const templateName = useTemplateName();
  const [filters, setFilters] = useState(NO_FILTERS);
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => () => setHoveredTemplateId(null), [setHoveredTemplateId]);

  const shown = useMemo(
    () =>
      filterTemplates(RESUME_TEMPLATES, filters, (template) => {
        const { name, bestFor } = textOf(template);
        return [name, bestFor, template.description, template.bestFor];
      }),
    [filters, textOf],
  );

  const filterBy = (change: Partial<TemplateFilterState>) => {
    // A card can leave the list from under the pointer, which then never says it left.
    setHoveredTemplateId(null);
    setFilters((current) => ({ ...current, ...change }));
  };

  const clearSearch = () => {
    filterBy({ query: '' });
    searchRef.current?.focus();
  };

  return (
    <section className={styles.panel} aria-label={t('title')}>
      <div className={styles.header}>
        <h2 className={styles.title}>{t('title')}</h2>
        <p className={styles.active}>{t('active', { name: templateName(cv.templateId) })}</p>
      </div>

      <TemplateSearch ref={searchRef} value={filters.query} onChange={(query) => filterBy({ query })} onClear={clearSearch} />
      <TemplateFilter value={filters.style} onChange={(style) => filterBy({ style })} counts={COUNTS} />

      <div className={styles.narrow}>
        <SegmentedButton<'all' | '1' | '2'>
          aria-label={t('columnsLabel')}
          items={[
            { id: 'all', label: tGallery('catAll') },
            { id: '1', label: tGallery('oneCol') },
            { id: '2', label: tGallery('twoCol') },
          ]}
          selectedKeys={[`${filters.columns}`]}
          onSelectionChange={([key]) => filterBy({ columns: key === '1' ? 1 : key === '2' ? 2 : 'all' })}
        />
        <Select<TemplateIndustry>
          className={styles.industry}
          variant="outlined"
          label={tGallery('industryLabel')}
          placeholder={tGallery('industryLabel')}
          items={INDUSTRIES.map((id) => ({ id, label: t(`industries.${id}`) }))}
          selectedKey={filters.industry}
          onSelectionChange={(industry) => filterBy({ industry })}
        />
      </div>

      <p className={styles.count} aria-live="polite">
        {tGallery('showingCount', { visible: shown.length, total: RESUME_TEMPLATES.length })}
      </p>

      {shown.length > 0 ? (
        <ul className={styles.grid}>
          {shown.map((template, index) => {
            const { name, bestFor } = textOf(template);
            return (
              <TemplatePickerCard
                key={template.id}
                template={template}
                name={name}
                bestFor={bestFor}
                isSelected={template.id === cv.templateId}
                isEarly={index < EARLY_IMAGES}
                onChoose={() => {
                  // Choosing the chosen one again would only add an empty undo step.
                  if (template.id !== cv.templateId) setTemplate(template.id);
                }}
                onPreview={setHoveredTemplateId}
              />
            );
          })}
        </ul>
      ) : (
        <div className={styles.empty}>
          <h3 className={styles.emptyTitle}>{tGallery('emptyTitle')}</h3>
          <p>{tGallery('emptyHint')}</p>
          <NativeButton
            variant="tonal"
            onClick={() => {
              filterBy(NO_FILTERS);
              searchRef.current?.focus();
            }}
          >
            {tGallery('showAll')}
          </NativeButton>
        </div>
      )}
    </section>
  );
}
