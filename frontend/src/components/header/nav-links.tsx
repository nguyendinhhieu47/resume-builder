'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';

import styles from './header.module.css';
import { linkCurrent } from './site-nav';

const LINKS = [
  { href: '/', label: 'home' },
  { href: '/templates', label: 'templates' },
  { href: '/pricing', label: 'pricing' },
  { href: '/blog', label: 'blog' },
] as const;

export interface NavLinksProps {
  pathname: string;
  className: string;
  onNavigate?: () => void;
}

export function NavLinks({ pathname, className, onNavigate }: NavLinksProps) {
  const t = useTranslations('common.nav');
  return (
    <ul className={className}>
      {LINKS.map(({ href, label }) => (
        <li key={href}>
          <Link
            href={href}
            aria-current={linkCurrent(pathname, href)}
            className={styles.link}
            onClick={onNavigate}
          >
            {t(label)}
          </Link>
        </li>
      ))}
    </ul>
  );
}
