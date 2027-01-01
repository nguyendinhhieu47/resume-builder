'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Plus } from 'lucide-react';

import {
  getClientSessionSnapshot,
  getServerSessionSnapshot,
  subscribeClientSession,
} from '@/lib/auth/client-session';

import { LanguageSwitcher } from '../language-switcher';
import { LinkButton } from '../link-button';
import { LogoMark } from '../logo-mark';
import { AccountLinkButton } from './account-link-button';
import styles from './header.module.css';
import { HeaderMenu } from './header-menu';
import { NavLinks } from './nav-links';
import { accountLink, hasOwnShell } from './site-nav';
import { ThemeButton } from './theme-button';

function useIsScrolled(): boolean {
  const [isScrolled, setScrolled] = useState(false);
  useEffect(() => {
    const update = () => setScrolled(window.scrollY > 4);
    update();
    window.addEventListener('scroll', update, { passive: true });
    return () => window.removeEventListener('scroll', update);
  }, []);
  return isScrolled;
}

function SiteHeader({ pathname }: { pathname: string }) {
  const t = useTranslations('common.nav');
  const isScrolled = useIsScrolled();
  const account = accountLink(
    useSyncExternalStore(subscribeClientSession, getClientSessionSnapshot, getServerSessionSnapshot),
  );

  return (
    <header className={styles.header} data-scrolled={isScrolled || undefined}>
      <div className={styles.bar}>
        <Link href="/" className={styles.brand}>
          <span className={styles.logo} aria-hidden="true">
            <LogoMark />
          </span>
          EzCV
        </Link>

        <nav aria-label={t('label')} className={styles.wide}>
          <NavLinks pathname={pathname} className={styles.links} />
        </nav>

        <div className={styles.actions}>
          <div className={styles.wide}>
            <LanguageSwitcher />
            <ThemeButton />
            <AccountLinkButton account={account} variant="text" />
          </div>
          <HeaderMenu pathname={pathname} account={account} />
          <LinkButton href="/dashboard?create=1">
            <span className={styles.create}>
              <Plus aria-hidden="true" />
              {t('cta')}
            </span>
          </LinkButton>
        </div>
      </div>
    </header>
  );
}

/** The header of the public pages. The workspace and the editors draw their own. */
export function Header() {
  const pathname = usePathname();
  return hasOwnShell(pathname) ? null : <SiteHeader pathname={pathname} />;
}
