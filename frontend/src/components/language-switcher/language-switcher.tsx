/**
 * @file language-switcher.tsx
 * @description Language Switcher button syncing choice to cookie & localStorage.
 * Updates locale without altering the clean URL path structure.
 */

'use client';

import React from 'react';
import { useLocale } from 'next-intl';
import { Globe } from 'lucide-react';
import type { AppLocale } from '@/i18n/request';
import styles from './language-switcher.module.css';

export interface LanguageSwitcherProps {
  className?: string;
  style?: React.CSSProperties;
}

export function LanguageSwitcher({ className, style }: LanguageSwitcherProps) {
  const currentLocale = useLocale() as AppLocale;

  const handleToggleLanguage = () => {
    const nextLocale: AppLocale = currentLocale === 'vi' ? 'en' : 'vi';

    if (typeof window !== 'undefined') {
      window.localStorage.setItem('NEXT_LOCALE', nextLocale);
      document.cookie = `NEXT_LOCALE=${nextLocale}; path=/; max-age=31536000; SameSite=Lax`;
      window.location.reload();
    }
  };

  const isVi = currentLocale === 'vi';

  return (
    <button
      type="button"
      className={`${styles.switcherBtn} ${className || ''}`}
      style={style}
      onClick={handleToggleLanguage}
      title={isVi ? 'Chuyển sang English (Switch to English)' : 'Chuyển sang Tiếng Việt (Switch to Vietnamese)'}
      aria-label="Toggle language"
      id="lang-switcher-btn"
    >
      <Globe size={14} aria-hidden="true" />
      <span className={styles.localeText}>{currentLocale.toUpperCase()}</span>
    </button>
  );
}
