'use client';

import {
  CloudUpload,
  Eraser,
  House,
  Languages,
  LogOut,
  MonitorSmartphone,
  Moon,
  Sparkles,
  User,
  UserRound,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Button } from 'react-aria-components/Button';

import { initials } from '@/components/avatar';
import { MenuButton, type MenuButtonProps, type MenuEntry } from '@/components/menu';
import { Shape } from '@/components/shape';
import { snackbars } from '@/components/snackbar';
import { LOCALE_META, SUPPORTED_LOCALES, normalizeLocale } from '@/i18n/locales';
import { useChangeLocale } from '@/i18n/use-change-locale';
import { useTheme } from '@/lib/theme';

import styles from './account-menu.module.css';
import type { WorkspaceSession } from './use-workspace-session';
import type { WorkspaceAccount } from './workspace-account';

const LANGUAGES = SUPPORTED_LOCALES.map((code) => ({ id: code, label: LOCALE_META[code].nativeLabel }));

function AccountAvatar({ account, size }: { account: WorkspaceAccount; size: number }) {
  return (
    <Shape name="flower" size={size} className={styles.avatar} style={{ fontSize: size * 0.34 }}>
      {(account.kind === 'user' && initials(account.name)) || <User className={styles.guestIcon} aria-hidden="true" />}
    </Shape>
  );
}

export interface AccountMenuProps {
  session: WorkspaceSession;
  /** The caller asks for confirmation. */
  onClearGuestSession: () => void;
  placement: MenuButtonProps['placement'];
}

/** The avatar and its menu: who is here, their session, and the preferences of this device. */
export function AccountMenu({ session, onClearGuestSession, placement }: AccountMenuProps) {
  const t = useTranslations('common.workspace');
  const { locale, changeLocale } = useChangeLocale();
  const { theme, toggleTheme } = useTheme();
  const { account, isSharedPc } = session;

  const name = account.kind === 'user' ? account.name : t('guestMode');
  const detail = account.kind === 'user' ? account.handle : t(account.hint);

  const toggles: Extract<MenuEntry, { kind: 'toggle-group' }>['options'] = [
    { id: 'dark', label: t('darkTheme'), icon: <Moon />, isSelected: theme === 'dark' },
  ];
  if (account.kind === 'guest') {
    toggles.push({
      id: 'shared',
      label: t('sharedPcMode'),
      icon: <MonitorSmartphone />,
      description: t('sharedPcActiveHint'),
      isSelected: isSharedPc,
    });
  }

  const items: MenuEntry[] = [
    {
      kind: 'radio-group',
      id: 'language',
      label: t('language'),
      icon: <Languages />,
      value: locale,
      options: LANGUAGES,
      onChange: (code) => changeLocale(normalizeLocale(code)),
      isSubmenu: true,
    },
    {
      kind: 'toggle-group',
      id: 'device',
      label: t('deviceSettings'),
      options: toggles,
      onChange: (id, isSelected) => {
        if (id === 'dark') toggleTheme();
        else if (!session.changeSharedPc(isSelected)) {
          snackbars.add({ text: t('sharedPcUnchanged'), closeLabel: t('close') });
        }
      },
    },
    { id: 'home', label: t('backToHome'), icon: <House />, href: '/' },
    { kind: 'divider', id: 'line' },
  ];

  if (account.kind === 'guest') {
    items.unshift({
      id: 'sign-in',
      label: t(account.signIn.label),
      icon: <CloudUpload />,
      href: account.signIn.href,
      isPrimary: true,
    });
    items.push({
      id: 'clear',
      label: t('clearGuestSession'),
      icon: <Eraser />,
      isDanger: true,
      onAction: onClearGuestSession,
    });
  } else {
    items.unshift(
      { id: 'account', label: t('account'), icon: <UserRound />, href: '/settings/account' },
      { id: 'credits', label: t('credits'), icon: <Sparkles />, href: '/settings/credits' },
    );
    items.push({ id: 'sign-out', label: t('signOut'), icon: <LogOut />, onAction: () => void session.signOut() });
  }

  return (
    <MenuButton
      trigger={
        <Button className={styles.trigger} aria-label={t('accountMenu', { name })}>
          <AccountAvatar account={account} size={48} />
        </Button>
      }
      aria-label={`${name}, ${detail}`}
      header={
        <div className={styles.who}>
          <AccountAvatar account={account} size={56} />
          <div className={styles.whoText}>
            <p className={styles.name}>{name}</p>
            <p className={styles.detail}>{detail}</p>
          </div>
        </div>
      }
      items={items}
      placement={placement}
    />
  );
}
