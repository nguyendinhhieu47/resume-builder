/**
 * @file template-picker-panel.tsx
 * @description In-workbench CV Template Selector panel with search, column & industry filters,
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
  Search,
  X,
} from 'lucide-react';
import type { UseCvBuilderReturn } from '../../hooks/use-cv-builder';
import { RESUME_TEMPLATES, type TemplateIndustry } from '../../lib/templates';
import styles from './template-picker-panel.module.css';

interface TemplatePickerPanelProps {
  builder: UseCvBuilderReturn;
}

export function TemplatePickerPanel({ builder }: TemplatePickerPanelProps) {
  const { cv, setTemplate, setHoveredTemplateId } = builder;
  const t = useTranslations('workbench.templatePicker');

  const [columnFilter, setColumnFilter] = useState<'all' | 1 | 2>('all');
  const [industryFilter, setIndustryFilter] = useState<TemplateIndustry>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [isIndustryMenuOpen, setIsIndustryMenuOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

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

  useEffect(() => {
    return () => setHoveredTemplateId(null);
  }, [setHoveredTemplateId]);

  const filteredTemplates = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return RESUME_TEMPLATES.filter((tpl) => {
      const matchCol = columnFilter === 'all' ? true : tpl.columns === columnFilter;
      const matchInd = industryFilter === 'all' ? true : tpl.industry === industryFilter;
      const matchSearch =
        !q ||
        tpl.name.toLowerCase().includes(q) ||
        tpl.badge.toLowerCase().includes(q) ||
        tpl.industryLabel.toLowerCase().includes(q) ||
        tpl.subtitle.toLowerCase().includes(q) ||
        tpl.tags.some((tag) => tag.toLowerCase().includes(q));
      return matchCol && matchInd && matchSearch;
    });
  }, [columnFilter, industryFilter, searchQuery]);

  const activeTemplate = useMemo(
    () => RESUME_TEMPLATES.find((tpl) => tpl.id === cv.templateId) || RESUME_TEMPLATES[0],
    [cv.templateId]
  );

  const selectedIndustryLabel = useMemo(() => {
    const found = industryOptions.find((opt) => opt.id === industryFilter);
    return found ? found.label : t('industries.all');
  }, [industryFilter, industryOptions, t]);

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
            <span>{t('active', { name: activeTemplate.name })}</span>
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
                  {industryFilter === opt.id && (
                    <Check size={12} style={{ color: 'var(--signal-accent)' }} />
                  )}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className={styles.gridScrollArea}>
        <div className={styles.cardsGrid}>
          {filteredTemplates.map((tpl) => {
            const isSelected = cv.templateId === tpl.id;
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
                title={t('selectTemplate', { name: tpl.name })}
              >
                <div className={`${styles.cardThumbnail} prism-rim prism-rim--inset`}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={tpl.imageUrl}
                    alt={`${tpl.name} template preview`}
                    loading="lazy"
                    decoding="async"
                    className={styles.cardImage}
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
                  <span className={styles.cardName}>{tpl.name}</span>
                  <span className={styles.cardIndustry}>
                    {tpl.badge} · {tpl.industryLabel}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
