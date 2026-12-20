/**
 * @file template-picker-panel.tsx
 * @description In-workbench CV Template Selector panel with search, column & industry and style filters,
 * instant pre-rendered static thumbnails, and hover-to-preview on the live A4 canvas.
 */

'use client';

import React, { useState, useMemo, useRef, useEffect } from 'react';
import { useTranslations } from 'next-intl';
import {
  Check,
  ChevronDown,
  LayoutTemplate,
  Briefcase,
  Palette,
  Search,
  X,
} from 'lucide-react';
import type { UseCvBuilderReturn } from '../../hooks/use-cv-builder';
import { LazyPreviewImage } from '@/components/lazy-preview-image';
import { RESUME_TEMPLATES, type TemplateIndustry } from '../../lib/templates';
import {
  TEMPLATE_STYLE_FILTERS,
  filterTemplates,
  type TemplateFilterState,
  type TemplateStyleFilter,
} from '../../lib/template-filter';
import { useTemplateDisplay } from '../../hooks/use-template-display';
import styles from './template-picker-panel.module.css';

interface TemplatePickerPanelProps {
  builder: UseCvBuilderReturn;
}

const STYLE_LABEL_KEYS: Record<TemplateStyleFilter, string> = {
  all: 'styles.all',
  'ats-standard': 'styles.atsStandard',
  modern: 'styles.modern',
  creative: 'styles.creative',
  engineering: 'styles.engineering',
  executive: 'styles.executive',
  photo: 'styles.photo',
};

interface FilterDropdownProps<T extends string> {
  icon: React.ReactNode;
  buttonLabel: string;
  value: T;
  options: { id: T; label: string }[];
  onChange: (id: T) => void;
}

function FilterDropdown<T extends string>({ icon, buttonLabel, value, options, onChange }: FilterDropdownProps<T>) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleOutsideClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [open]);

  return (
    <div className={styles.industryDropdownWrap} ref={ref}>
      <button
        type="button"
        className={styles.industryDropdownBtn}
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="listbox"
      >
        {icon}
        <span>{buttonLabel}</span>
        <ChevronDown size={11} />
      </button>

      {open && (
        <div className={styles.industryMenu} role="listbox">
          {options.map((opt) => (
            <button
              key={opt.id}
              type="button"
              role="option"
              aria-selected={value === opt.id}
              className={`${styles.industryMenuItem} ${value === opt.id ? styles.industryMenuItemActive : ''}`}
              onClick={() => {
                onChange(opt.id);
                setOpen(false);
              }}
            >
              <span>{opt.label}</span>
              {value === opt.id && <Check size={12} style={{ color: 'var(--signal-accent)' }} />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function TemplatePickerPanel({ builder }: TemplatePickerPanelProps) {
  const { cv, setTemplate, setHoveredTemplateId } = builder;
  const t = useTranslations('workbench.templatePicker');
  const display = useTemplateDisplay();

  const [columnFilter, setColumnFilter] = useState<TemplateFilterState['columns']>('all');
  const [industryFilter, setIndustryFilter] = useState<TemplateIndustry>('all');
  const [styleFilter, setStyleFilter] = useState<TemplateStyleFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const industryOptions = useMemo(
    () => [
      { id: 'all' as TemplateIndustry, label: t('industries.all') },
      { id: 'engineering' as TemplateIndustry, label: t('industries.engineering') },
      { id: 'executive' as TemplateIndustry, label: t('industries.executive') },
      { id: 'finance' as TemplateIndustry, label: t('industries.finance') },
      { id: 'creative' as TemplateIndustry, label: t('industries.creative') },
    ],
    [t]
  );

  const styleOptions = useMemo(
    () => TEMPLATE_STYLE_FILTERS.map((id) => ({ id, label: t(STYLE_LABEL_KEYS[id] as never) })),
    [t]
  );

  useEffect(() => {
    return () => setHoveredTemplateId(null);
  }, [setHoveredTemplateId]);

  const filteredTemplates = useMemo(
    () =>
      filterTemplates(
        RESUME_TEMPLATES,
        { columns: columnFilter, industry: industryFilter, style: styleFilter, query: searchQuery },
        (tpl) => {
          const text = display(tpl);
          return [text.name, text.bestFor];
        }
      ),
    [columnFilter, industryFilter, styleFilter, searchQuery, display]
  );

  const activeTemplate = useMemo(
    () => RESUME_TEMPLATES.find((tpl) => tpl.id === cv.templateId) || RESUME_TEMPLATES[0],
    [cv.templateId]
  );

  const labelOf = <T extends string>(options: { id: T; label: string }[], id: T) =>
    options.find((opt) => opt.id === id)?.label ?? options[0].label;

  return (
    <div className={styles.panelRoot}>
      <div className={styles.panelHeader}>
        <div className={styles.panelHeaderTop}>
          <h2 className={styles.panelTitle}>
            <LayoutTemplate size={16} />
            <span>{t('title')}</span>
          </h2>

          <div className={styles.activeTemplateBadge}>
            <span className={styles.activeDot} />
            <span>{t('active', { name: display(activeTemplate).name })}</span>
          </div>
        </div>
      </div>

      <div className={styles.filterToolbar}>
        <label className={styles.searchWrap}>
          <Search size={13} className={styles.searchIcon} aria-hidden="true" />
          <input
            type="text"
            className={styles.searchInput}
            placeholder={t('searchPlaceholder')}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
          {searchQuery ? (
            <button
              type="button"
              className={styles.searchClear}
              onClick={() => setSearchQuery('')}
              aria-label="Clear template search"
            >
              <X size={12} />
            </button>
          ) : null}
        </label>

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

        <div className={styles.dropdownGroup}>
          <FilterDropdown
            icon={<Palette size={12} />}
            buttonLabel={t('stylePrefix', { label: labelOf(styleOptions, styleFilter) })}
            value={styleFilter}
            options={styleOptions}
            onChange={setStyleFilter}
          />
          <FilterDropdown
            icon={<Briefcase size={12} />}
            buttonLabel={t('industryPrefix', { label: labelOf(industryOptions, industryFilter) })}
            value={industryFilter}
            options={industryOptions}
            onChange={setIndustryFilter}
          />
        </div>
      </div>

      {filteredTemplates.length === 0 ? <p className={styles.emptyState}>{t('noResults')}</p> : null}

      <div className={styles.gridScrollArea}>
        <div className={styles.cardsGrid}>
          {filteredTemplates.map((tpl, idx) => {
            const isSelected = cv.templateId === tpl.id;
            const name = display(tpl).name;
            const subline =
              tpl.category === 'photo'
                ? tpl.atsSafe
                  ? t('atsReadable')
                  : display(tpl).bestFor
                : `${tpl.badge} · ${tpl.industryLabel}`;
            return (
              <button
                key={tpl.id}
                type="button"
                className={`${styles.card} ${isSelected ? styles.cardActive : ''} prism-group`}
                onClick={() => setTemplate(tpl.id)}
                onMouseEnter={() => setHoveredTemplateId(tpl.id)}
                onMouseLeave={() => setHoveredTemplateId(null)}
                onFocus={() => setHoveredTemplateId(tpl.id)}
                onBlur={() => setHoveredTemplateId(null)}
                title={t('selectTemplate', { name })}
              >
                <div className={`${styles.cardThumbnail} prism-rim prism-rim--inset`}>
                  <LazyPreviewImage
                    src={tpl.imageUrl}
                    alt={`${name} template preview`}
                    eager={idx < 8}
                    imgClassName={styles.cardImage}
                  />

                  {isSelected && (
                    <span className={styles.activeCheckPill}>
                      <Check size={14} strokeWidth={2.5} />
                    </span>
                  )}

                  <span className={styles.columnBadgeOnCard}>
                    {tpl.columns === 1 ? t('filter1Col') : t('filter2Col')}
                  </span>
                </div>

                <div className={styles.cardMeta}>
                  <span className={styles.cardName}>{name}</span>
                  <span className={styles.cardIndustry}>{subline}</span>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
