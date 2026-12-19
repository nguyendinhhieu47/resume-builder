/**
 * @file mobile-workbench-nav.tsx
 * @description Bottom tool bar and floating preview button for the CV workbench on
 * phones and portrait tablets. Hidden by CSS on wider screens, where the toolbar tabs
 * and the split preview pane do the same job.
 */

'use client';

import React, { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Eye, LayoutTemplate, Palette, PenLine, ShieldCheck, Sparkles, X } from 'lucide-react';
import type { BuilderViewMode } from '../lib/workbench-url-state';
import styles from './mobile-workbench-nav.module.css';

type ToolMode = Exclude<BuilderViewMode, 'preview'>;

const TOOLS: ReadonlyArray<{ mode: ToolMode; labelKey: string; Icon: typeof PenLine }> = [
  { mode: 'split', labelKey: 'edit', Icon: PenLine },
  { mode: 'templates', labelKey: 'templates', Icon: LayoutTemplate },
  { mode: 'design', labelKey: 'design', Icon: Palette },
  { mode: 'ai', labelKey: 'ai', Icon: Sparkles },
  { mode: 'ats', labelKey: 'check', Icon: ShieldCheck },
];

export interface MobileWorkbenchNavProps {
  viewMode: BuilderViewMode;
  onChange: (mode: BuilderViewMode) => void;
}

export function MobileWorkbenchNav({ viewMode, onChange }: MobileWorkbenchNavProps) {
  const t = useTranslations('workbench.mobileNav');
  // Tool to return to when the full-screen preview closes.
  const [returnMode, setReturnMode] = useState<ToolMode>('split');
  const isPreview = viewMode === 'preview';
  const activeTool: ToolMode = viewMode === 'preview' ? returnMode : viewMode;

  const openPreview = () => {
    if (viewMode !== 'preview') setReturnMode(viewMode);
    onChange('preview');
  };

  return (
    <div className={styles.nav} data-mode={viewMode}>
      <button
        type="button"
        className={styles.previewFab}
        onClick={isPreview ? () => onChange(returnMode) : openPreview}
        aria-pressed={isPreview}
      >
        {isPreview ? <X size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}
        <span>{isPreview ? t('closePreview') : t('preview')}</span>
      </button>

      <nav className={styles.bar} aria-label={t('aria')}>
        {TOOLS.map(({ mode, labelKey, Icon }) => (
          <button
            key={mode}
            type="button"
            className={styles.tool}
            aria-current={!isPreview && activeTool === mode ? 'page' : undefined}
            data-active={activeTool === mode ? 'true' : undefined}
            onClick={() => onChange(mode)}
          >
            <Icon size={18} aria-hidden="true" />
            <span>{t(labelKey)}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}
