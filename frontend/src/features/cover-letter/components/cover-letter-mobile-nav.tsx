/**
 * @file cover-letter-mobile-nav.tsx
 * @description Bottom bar for the cover letter editor on phones and portrait tablets:
 * switches between the letter fields, the AI draft card and the PDF preview.
 * Hidden by CSS on wider screens, where all three are visible side by side.
 */

'use client';

import React from 'react';
import { useTranslations } from 'next-intl';
import { Eye, PenLine, Sparkles } from 'lucide-react';
import styles from './cover-letter-workbench.module.css';

export type CoverLetterMobileView = 'edit' | 'ai' | 'preview';

const ITEMS: ReadonlyArray<{ view: CoverLetterMobileView; labelKey: string; Icon: typeof PenLine }> = [
  { view: 'edit', labelKey: 'edit', Icon: PenLine },
  { view: 'ai', labelKey: 'ai', Icon: Sparkles },
  { view: 'preview', labelKey: 'preview', Icon: Eye },
];

export function CoverLetterMobileNav({
  value,
  onChange,
}: {
  value: CoverLetterMobileView;
  onChange: (view: CoverLetterMobileView) => void;
}) {
  const t = useTranslations('workbench.mobileNav');
  const tLetter = useTranslations('workspace.coverLetter');

  return (
    <nav className={styles.mobileNav} aria-label={tLetter('mobileNavAria')}>
      {ITEMS.map(({ view, labelKey, Icon }) => (
        <button
          key={view}
          type="button"
          className={styles.mobileNavItem}
          aria-current={value === view ? 'page' : undefined}
          onClick={() => onChange(view)}
        >
          <Icon size={18} aria-hidden="true" />
          <span>{t(labelKey)}</span>
        </button>
      ))}
    </nav>
  );
}
