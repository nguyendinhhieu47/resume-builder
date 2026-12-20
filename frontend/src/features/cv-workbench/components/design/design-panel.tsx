'use client';

import React from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { InfoTooltip } from '@/components';
import type {
  AvatarShape,
  ResumeSectionOrderKey,
  SkillDisplayStyle,
} from '@/contracts/cv.contract';
import {
  LOCALE_META,
  SUPPORTED_LOCALES,
  resolveDocumentLanguage,
  type DocumentLanguage,
} from '@/i18n/locales';
import { isBuiltInDefaultSectionTitle } from '@/lib/resume-presets';
import type { UseCvBuilderReturn } from '../../hooks/use-cv-builder';
import styles from './design-panel.module.css';

interface DesignPanelProps {
  builder: UseCvBuilderReturn;
}

const COLOR_SWATCHES = [
  '#111827',
  '#1e293b',
  '#0ea5e9',
  '#059669',
  '#4f46e5',
  '#4c1d95',
  '#9a3412',
  '#be123c',
];

export function DesignPanel({ builder }: DesignPanelProps) {
  const locale = useLocale();
  const t = useTranslations('workbench.design');
  const { cv, updateDesignConfig, resetDesignConfig } = builder;
  const design = cv.designConfig ?? {
    paperSize: 'a4' as const,
    fontSize: 10.5,
    lineHeight: 0.62,
    marginMm: 16,
    sidebarPosition: undefined,
  };

  const docLang = (design.documentLanguage ?? 'auto') as DocumentLanguage;
  const effectiveDocLang = resolveDocumentLanguage(docLang, locale);
  const showAvatar = design.showAvatar !== false;
  const avatarShape = (design.avatarShape ?? 'circle') as AvatarShape;

  const handleDocumentLanguageChange = (nextLang: DocumentLanguage) => {
    const existingTitles = cv.designConfig?.sectionTitles;
    if (!existingTitles) {
      updateDesignConfig({ documentLanguage: nextLang });
      return;
    }
    const cleanedTitles: Record<string, string> = {};
    for (const [k, v] of Object.entries(existingTitles)) {
      if (v && !isBuiltInDefaultSectionTitle(k as ResumeSectionOrderKey, v)) {
        cleanedTitles[k] = v;
      }
    }
    updateDesignConfig({
      documentLanguage: nextLang,
      sectionTitles: cleanedTitles,
    });
  };

  const skillDisplayOptions: ReadonlyArray<{
    id: SkillDisplayStyle | undefined;
    label: string;
  }> = [
    { id: undefined, label: t('autoTemplate') },
    { id: 'inline', label: t('skillInline') },
    { id: 'pills', label: t('skillPills') },
    { id: 'bars', label: t('skillBars') },
    { id: 'dots', label: t('skillDots') },
    { id: 'stars', label: t('skillStars') },
  ];

  return (
    <aside className={styles.panel} aria-label={t('ariaLabel')}>
      <div className={styles.header}>
        <h3 className={styles.title}>{t('title')}</h3>
        <button type="button" className={styles.resetBtn} onClick={resetDesignConfig}>
          {t('resetDefaults')}
        </button>
      </div>

      <div className={styles.body}>
        {/* CV Document Language */}
        <div className={styles.group}>
          <div className={styles.labelRow}>
            <span className={styles.labelWithTip}>
              <span>{t('documentLanguage')}</span>
              <InfoTooltip
                icon="lightbulb"
                align="left"
                title={t('documentLanguage')}
                content={t('documentLanguageHint')}
              />
            </span>
            <span className={styles.valueTag}>{LOCALE_META[effectiveDocLang].shortLabel}</span>
          </div>
          <div className={styles.pillRow}>
            <button
              type="button"
              className={`${styles.pillBtn} ${docLang === 'auto' ? styles.pillBtnActive : ''}`}
              onClick={() => handleDocumentLanguageChange('auto')}
            >
              {t('documentLanguageAuto')}
            </button>
            {SUPPORTED_LOCALES.map((code) => (
              <button
                key={code}
                type="button"
                className={`${styles.pillBtn} ${docLang === code ? styles.pillBtnActive : ''}`}
                onClick={() => handleDocumentLanguageChange(code)}
              >
                {LOCALE_META[code].nativeLabel}
              </button>
            ))}
          </div>
        </div>

        {/* Paper Format */}
        <div className={styles.group}>
          <div className={styles.labelRow}>
            <span>{t('paperSize')}</span>
            <span className={styles.valueTag}>{(design.paperSize || 'a4').toUpperCase()}</span>
          </div>
          <div className={styles.pillRow}>
            {(['a4', 'letter'] as const).map((paper) => (
              <button
                key={paper}
                type="button"
                className={`${styles.pillBtn} ${design.paperSize === paper ? styles.pillBtnActive : ''}`}
                onClick={() => updateDesignConfig({ paperSize: paper })}
              >
                {paper === 'a4' ? t('paperA4') : t('paperLetter')}
              </button>
            ))}
          </div>
        </div>

        {/* Font Family */}
        <div className={styles.group}>
          <div className={styles.labelRow}>
            <span>{t('fontFamily')}</span>
            <span className={styles.valueTag}>{design.fontFamily || t('templateDefault')}</span>
          </div>
          <div className={styles.pillRow}>
            {(
              [
                { id: undefined, label: t('autoTemplate') },
                { id: 'serif', label: t('fontSerif') },
                { id: 'sans', label: t('fontSans') },
                { id: 'mono', label: t('fontMono') },
              ] as const
            ).map((f) => (
              <button
                key={f.label}
                type="button"
                className={`${styles.pillBtn} ${design.fontFamily === f.id ? styles.pillBtnActive : ''}`}
                onClick={() => updateDesignConfig({ fontFamily: f.id })}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {/* Accent Color */}
        <div className={styles.group}>
          <div className={styles.labelRow}>
            <span>{t('accentColor')}</span>
            <span className={styles.valueTag}>{design.primaryColor || t('templateDefault')}</span>
          </div>
          <div className={styles.swatches}>
            <button
              type="button"
              className={`${styles.pillBtn} ${!design.primaryColor ? styles.pillBtnActive : ''}`}
              onClick={() => updateDesignConfig({ primaryColor: undefined })}
            >
              {t('accentAuto')}
            </button>
            {COLOR_SWATCHES.map((hex) => (
              <button
                key={hex}
                type="button"
                className={`${styles.swatch} ${design.primaryColor === hex ? styles.swatchActive : ''}`}
                style={{ backgroundColor: hex }}
                onClick={() => updateDesignConfig({ primaryColor: hex })}
                aria-label={`${t('accentColor')} ${hex}`}
              />
            ))}
            <input
              type="color"
              className={styles.colorInput}
              value={design.primaryColor || '#1e293b'}
              onChange={(e) => updateDesignConfig({ primaryColor: e.target.value })}
              title={t('customHexTitle')}
            />
          </div>
        </div>

        {/* Font Size */}
        <div className={styles.group}>
          <div className={styles.labelRow}>
            <span>{t('fontSize')}</span>
            <span className={styles.valueTag}>{design.fontSize ?? 10.5} pt</span>
          </div>
          <input
            type="range"
            min={8.5}
            max={13}
            step={0.5}
            className={styles.slider}
            value={design.fontSize ?? 10.5}
            onChange={(e) => updateDesignConfig({ fontSize: parseFloat(e.target.value) })}
          />
        </div>

        {/* Page Margins */}
        <div className={styles.group}>
          <div className={styles.labelRow}>
            <span>{t('margins')}</span>
            <span className={styles.valueTag}>{design.marginMm ?? 16} mm</span>
          </div>
          <input
            type="range"
            min={10}
            max={26}
            step={1}
            className={styles.slider}
            value={design.marginMm ?? 16}
            onChange={(e) => updateDesignConfig({ marginMm: parseInt(e.target.value, 10) })}
          />
        </div>

        {/* Skill Display Style */}
        <div className={styles.group}>
          <div className={styles.labelRow}>
            <span className={styles.labelWithTip}>
              <span>{t('skillDisplay')}</span>
              <InfoTooltip
                icon="lightbulb"
                align="left"
                title={t('skillTooltipTitle')}
                content={t('skillTooltipContent')}
              />
            </span>
            <span className={styles.valueTag}>
              {skillDisplayOptions.find((opt) => opt.id === design.skillStyle)?.label ||
                t('autoTemplate')}
            </span>
          </div>
          <div className={styles.pillRow}>
            {skillDisplayOptions.map((opt) => (
              <button
                key={opt.label}
                type="button"
                className={`${styles.pillBtn} ${design.skillStyle === opt.id ? styles.pillBtnActive : ''}`}
                onClick={() => updateDesignConfig({ skillStyle: opt.id })}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Profile Photo (Avatar) Display & Shape */}
        <div className={styles.group}>
          <div className={styles.labelRow}>
            <span className={styles.labelWithTip}>
              <span>{t('avatarTitle')}</span>
              <InfoTooltip
                icon="lightbulb"
                align="left"
                title={t('avatarTitle')}
                content={t('avatarAtsNote')}
              />
            </span>
            <span className={styles.valueTag}>
              {showAvatar ? t('avatarShow') : t('avatarHide')}
            </span>
          </div>
          <div className={styles.pillRow}>
            <button
              type="button"
              className={`${styles.pillBtn} ${showAvatar ? styles.pillBtnActive : ''}`}
              onClick={() => updateDesignConfig({ showAvatar: true })}
            >
              {t('avatarShow')}
            </button>
            <button
              type="button"
              className={`${styles.pillBtn} ${!showAvatar ? styles.pillBtnActive : ''}`}
              onClick={() => updateDesignConfig({ showAvatar: false })}
            >
              {t('avatarHide')}
            </button>
          </div>
          {showAvatar && (
            <div className={styles.pillRow} style={{ marginTop: '6px' }}>
              {(
                [
                  { id: 'circle' as AvatarShape, label: t('avatarCircle') },
                  { id: 'rounded' as AvatarShape, label: t('avatarRounded') },
                  { id: 'square' as AvatarShape, label: t('avatarSquare') },
                ] as const
              ).map((shape) => (
                <button
                  key={shape.id}
                  type="button"
                  className={`${styles.pillBtn} ${avatarShape === shape.id ? styles.pillBtnActive : ''}`}
                  onClick={() => updateDesignConfig({ avatarShape: shape.id })}
                >
                  {shape.label}
                </button>
              ))}
            </div>
          )}
          <p style={{ margin: '4px 0 0', fontSize: '11px', color: 'var(--text-tertiary)', lineHeight: 1.4 }}>
            {t('avatarAtsNote')}
          </p>
        </div>

        {/* Sidebar Position for 2-column templates */}
        <div className={styles.group}>
          <div className={styles.labelRow}>
            <span>{t('sidebarSide')}</span>
            <span className={styles.valueTag}>
              {design.sidebarPosition === 'left'
                ? t('sidebarLeft')
                : design.sidebarPosition === 'right'
                  ? t('sidebarRight')
                  : t('autoTemplate')}
            </span>
          </div>
          <div className={styles.pillRow}>
            {(
              [
                { id: undefined, label: t('autoTemplate') },
                { id: 'left', label: t('sidebarLeft') },
                { id: 'right', label: t('sidebarRight') },
              ] as const
            ).map((pos) => (
              <button
                key={pos.label}
                type="button"
                className={`${styles.pillBtn} ${design.sidebarPosition === pos.id ? styles.pillBtnActive : ''}`}
                onClick={() => updateDesignConfig({ sidebarPosition: pos.id })}
              >
                {pos.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </aside>
  );
}
