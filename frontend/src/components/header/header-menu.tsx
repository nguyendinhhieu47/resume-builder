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
  /** For closing from inside the panel: what had the focus is about to go. */
  const closeToButton = () => {
    buttonRef.current?.focus();
    close();
  };

  useDismiss(rootRef, isOpen, close);

  return (
    <div
      ref={rootRef}
      className={styles.narrow}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && isOpen) closeToButton();
      }}
    >
      <NativeIconButton
        ref={buttonRef}
        aria-label={t('menu')}
        aria-expanded={isOpen}
        aria-controls={isOpen ? panelId : undefined}
        onClick={(event) => {
          // Safari does not focus a pressed button, and Escape needs the focus in here.
          event.currentTarget.focus();
          setOpenOn(isOpen ? null : pathname);
        }}
      >
        {isOpen ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
      </NativeIconButton>

      {isOpen ? (
        // Focusable, so that a press on an empty part keeps the focus, and with it the keys, in here.
        <div id={panelId} className={styles.panel} tabIndex={-1}>
          <nav aria-label={t('label')}>
            <NavLinks pathname={pathname} className={styles.panelLinks} onNavigate={closeToButton} />
          </nav>
          <div className={styles.panelSettings}>
            <LanguageSwitcher align="left" rowClassName={styles.link} />
            <ThemeButton rowClassName={styles.link} />
          </div>
          <AccountLinkButton account={account} variant="outlined" onClick={closeToButton} />
        </div>
      ) : null}
    </div>
  );
}
