/**
 * @file language-switcher.tsx
 * @description 6-locale Language Switcher dropdown syncing choice to cookie & localStorage
 * and refreshing server-rendered messages in-place via `router.refresh()`.
 */

'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useLocale } from 'next-intl';
import { Check, ChevronDown, Globe } from 'lucide-react';
import {
  LOCALE_META,
  SUPPORTED_LOCALES,
  normalizeLocale,
  type AppLocale,
} from '@/i18n/locales';
import styles from './language-switcher.module.css';

export interface LanguageSwitcherProps {
  className?: string;
  style?: React.CSSProperties;
  placement?: 'bottom' | 'top';
  align?: 'right' | 'left';
}

function persistLocalePreference(nextLocale: AppLocale): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem('NEXT_LOCALE', nextLocale);
  document.cookie = `NEXT_LOCALE=${nextLocale}; path=/; max-age=31536000; SameSite=Lax`;
  document.documentElement.lang = nextLocale;
}

export function LanguageSwitcher({
  className,
  style,
  placement = 'bottom',
  align = 'right',
}: LanguageSwitcherProps) {
  const router = useRouter();
  const rawLocale = useLocale();
  const currentLocale = normalizeLocale(rawLocale);
  const currentMeta = LOCALE_META[currentLocale];

  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const handleSelectLocale = (nextLocale: AppLocale) => {
    setOpen(false);
    if (nextLocale === currentLocale) return;
    persistLocalePreference(nextLocale);
    router.refresh();
  };

  return (
    <div ref={containerRef} className={styles.wrapper}>
      <button
        type="button"
        className={`${styles.switcherBtn} ${className || ''}`}
        style={style}
        onClick={() => setOpen((prev) => !prev)}
        title={currentMeta.nativeLabel}
        aria-label="Select language"
        aria-haspopup="listbox"
        aria-expanded={open}
        id="lang-switcher-btn"
      >
        <Globe size={14} aria-hidden="true" />
        <span className={styles.localeText}>{currentMeta.shortLabel}</span>
        <ChevronDown
          size={12}
          aria-hidden="true"
          className={`${styles.chevron} ${open ? styles.chevronOpen : ''}`}
        />
      </button>

      {open ? (
        <div
          role="listbox"
          aria-label="Select language"
          className={`${styles.menu} ${
            placement === 'top' ? styles.menuTop : styles.menuBottom
          } ${align === 'left' ? styles.menuLeft : styles.menuRight}`}
        >
          {SUPPORTED_LOCALES.map((code) => {
            const meta = LOCALE_META[code];
            const active = code === currentLocale;
            return (
              <button
                key={code}
                type="button"
                role="option"
                aria-selected={active}
                className={`${styles.option} ${active ? styles.optionActive : ''}`}
                onClick={() => handleSelectLocale(code)}
              >
                <span className={styles.optionMain}>
                  <span className={styles.optionCode}>{meta.shortLabel}</span>
                  <span>{meta.nativeLabel}</span>
                </span>
                {active ? <Check size={13} aria-hidden="true" /> : null}
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
