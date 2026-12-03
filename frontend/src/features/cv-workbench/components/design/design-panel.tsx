'use client';

import React from 'react';
import { InfoTooltip } from '@/components';
import type { SkillDisplayStyle } from '@/contracts/cv.contract';
import type { UseCvBuilderReturn } from '../../hooks/use-cv-builder';
import styles from './design-panel.module.css';

interface DesignPanelProps {
  builder: UseCvBuilderReturn;
}

const SKILL_DISPLAY_OPTIONS: ReadonlyArray<{
  id: SkillDisplayStyle | undefined;
  label: string;
}> = [
  { id: undefined, label: 'Auto (Template)' },
  { id: 'inline', label: 'Inline Text' },
  { id: 'pills', label: 'Pills' },
  { id: 'bars', label: 'Progress Bars' },
  { id: 'dots', label: 'Rating Dots' },
];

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
  const { cv, updateDesignConfig, resetDesignConfig } = builder;
  const design = cv.designConfig ?? {
    paperSize: 'a4' as const,
    fontSize: 10.5,
    lineHeight: 0.62,
    marginMm: 16,
    sidebarPosition: undefined,
  };

  return (
    <aside className={styles.panel} aria-label="Resume Design Customization">
      <div className={styles.header}>
        <h3 className={styles.title}>Design &amp; Layout</h3>
        <button type="button" className={styles.resetBtn} onClick={resetDesignConfig}>
          Reset Defaults
        </button>
      </div>

      <div className={styles.body}>
        {/* Paper Format */}
        <div className={styles.group}>
          <div className={styles.labelRow}>
            <span>Paper Size</span>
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
                {paper === 'a4' ? 'A4 (210 × 297mm)' : 'US Letter'}
              </button>
            ))}
          </div>
        </div>

        {/* Font Family */}
        <div className={styles.group}>
          <div className={styles.labelRow}>
            <span>Typography Family</span>
            <span className={styles.valueTag}>{design.fontFamily || 'Template Default'}</span>
          </div>
          <div className={styles.pillRow}>
            {(
              [
                { id: undefined, label: 'Auto (Template)' },
                { id: 'serif', label: 'Serif (Harvard)' },
                { id: 'sans', label: 'Sans (Inter)' },
                { id: 'mono', label: 'Mono (JetBrains)' },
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
            <span>Accent Color</span>
            <span className={styles.valueTag}>{design.primaryColor || 'Template Default'}</span>
          </div>
          <div className={styles.swatches}>
            <button
              type="button"
              className={`${styles.pillBtn} ${!design.primaryColor ? styles.pillBtnActive : ''}`}
              onClick={() => updateDesignConfig({ primaryColor: undefined })}
            >
              Auto
            </button>
            {COLOR_SWATCHES.map((hex) => (
              <button
                key={hex}
                type="button"
                className={`${styles.swatch} ${design.primaryColor === hex ? styles.swatchActive : ''}`}
                style={{ backgroundColor: hex }}
                onClick={() => updateDesignConfig({ primaryColor: hex })}
                aria-label={`Select accent color ${hex}`}
              />
            ))}
            <input
              type="color"
              className={styles.colorInput}
              value={design.primaryColor || '#1e293b'}
              onChange={(e) => updateDesignConfig({ primaryColor: e.target.value })}
              title="Custom hex color"
            />
          </div>
        </div>

        {/* Font Size */}
        <div className={styles.group}>
          <div className={styles.labelRow}>
            <span>Base Font Size</span>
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
            <span>Page Margins</span>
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
              <span>Skill Display</span>
              <InfoTooltip
                icon="lightbulb"
                align="left"
                title="Visual vs. ATS Skills"
                content="Progress Bars and Rating Dots help SME recruiters scan proficiency quickly while keeping all skill keywords ATS-readable. Use Inline Text for strict enterprise ATS portals."
              />
            </span>
            <span className={styles.valueTag}>
              {SKILL_DISPLAY_OPTIONS.find((opt) => opt.id === design.skillStyle)?.label ||
                'Auto (Template)'}
            </span>
          </div>
          <div className={styles.pillRow}>
            {SKILL_DISPLAY_OPTIONS.map((opt) => (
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

        {/* Sidebar Position for 2-column templates */}
        <div className={styles.group}>
          <div className={styles.labelRow}>
            <span>2-Column Sidebar Side</span>
            <span className={styles.valueTag}>{design.sidebarPosition || 'Auto (Template)'}</span>
          </div>
          <div className={styles.pillRow}>
            {(
              [
                { id: undefined, label: 'Auto (Template)' },
                { id: 'left', label: 'Left Sidebar' },
                { id: 'right', label: 'Right Sidebar' },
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
