'use client';

import { useId, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Menu, X } from 'lucide-react';

import { useDismiss } from '@/lib/use-dismiss';

import { LanguageSwitcher } from '../language-switcher';
import { NativeIconButton } from '../native-icon-button';
import { AccountLinkButton } from './account-link-button';
import styles from './header.module.css';
import { NavLinks } from './nav-links';
import type { AccountLink } from './site-nav';
import { ThemeButton } from './theme-button';

export interface HeaderMenuProps {
  pathname: string;
  account: AccountLink;
}

/** On narrow screens: a button and the panel with everything the bar has no room for. */
export function HeaderMenu({ pathname, account }: HeaderMenuProps) {
  const t = useTranslations('common.nav');
  // The page it was opened on, so that going to another page closes it.
  const [openOn, setOpenOn] = useState<string | null>(null);
  const isOpen = openOn === pathname;
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const close = () => setOpenOn(null);

  useDismiss(rootRef, isOpen, close);

  return (
    <div
      ref={rootRef}
      className={styles.narrow}
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || !isOpen) return;
        buttonRef.current?.focus();
        close();
      }}
    >
      <NativeIconButton
        ref={buttonRef}
        aria-label={t('menu')}
        aria-expanded={isOpen}
        aria-controls={isOpen ? panelId : undefined}
        onClick={() => setOpenOn(isOpen ? null : pathname)}
      >
        {isOpen ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
      </NativeIconButton>

      {isOpen ? (
        <div id={panelId} className={styles.panel}>
          <nav aria-label={t('label')}>
            <NavLinks pathname={pathname} className={styles.panelLinks} onNavigate={close} />
          </nav>
          <div className={styles.panelActions}>
            <LanguageSwitcher align="left" showLabel />
            <ThemeButton showLabel />
          </div>
          <AccountLinkButton account={account} variant="outlined" onClick={close} />
        </div>
      ) : null}
    </div>
  );
}
