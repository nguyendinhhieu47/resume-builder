'use client';

import { useTranslations } from 'next-intl';
import { Moon, Sun } from 'lucide-react';

import { useTheme } from '@/lib/theme';

import { NativeIconButton } from '../native-icon-button';

export interface ThemeButtonProps {
  /** Draws the button as a labelled row with this class instead of as an icon. */
  rowClassName?: string;
}

/** Named and drawn after the theme it switches to. */
export function ThemeButton({ rowClassName }: ThemeButtonProps) {
  const t = useTranslations('common.nav');
  const { theme, toggleTheme } = useTheme();
  const label = theme === 'dark' ? t('toLightTheme') : t('toDarkTheme');
  const icon = theme === 'dark' ? <Sun aria-hidden="true" /> : <Moon aria-hidden="true" />;

  return rowClassName ? (
    <button type="button" className={rowClassName} onClick={toggleTheme}>
      {icon}
      {label}
    </button>
  ) : (
    <NativeIconButton aria-label={label} title={label} onClick={toggleTheme}>
      {icon}
    </NativeIconButton>
  );
}
