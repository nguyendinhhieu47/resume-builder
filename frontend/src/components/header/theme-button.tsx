'use client';

import { useTranslations } from 'next-intl';
import { Moon, Sun } from 'lucide-react';

import { useTheme } from '@/lib/theme';

import { NativeButton } from '../native-button';
import { NativeIconButton } from '../native-icon-button';

/** Named and drawn after the theme it switches to. */
export function ThemeButton({ showLabel = false }: { showLabel?: boolean }) {
  const t = useTranslations('common.nav');
  const { theme, toggleTheme } = useTheme();
  const label = theme === 'dark' ? t('toLightTheme') : t('toDarkTheme');
  const icon = theme === 'dark' ? <Sun aria-hidden="true" /> : <Moon aria-hidden="true" />;

  return showLabel ? (
    <NativeButton variant="tonal" icon={icon} onClick={toggleTheme}>
      {label}
    </NativeButton>
  ) : (
    <NativeIconButton aria-label={label} title={label} onClick={toggleTheme}>
      {icon}
    </NativeIconButton>
  );
}
