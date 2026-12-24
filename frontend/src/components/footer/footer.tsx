'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';

import { hasOwnShell } from '../header/site-nav';
import styles from './footer.module.css';
import { ShutterWordmark } from './shutter-wordmark';
import { SignupForm, type SignupFormProps } from './signup-form';

const SOURCE_URL = 'https://github.com/nguyendinhhieu47/resume-builder';
const SINCE = 2026;

export interface FooterProps {
  /** Without one there is nothing to sign up to, so the form is not shown. */
  onSubscribe?: SignupFormProps['onSubscribe'];
}

/** The footer of the public pages, on the pages that show the site header. */
export function Footer({ onSubscribe }: FooterProps) {
  const pathname = usePathname();
  const tNav = useTranslations('common.nav');
  const t = useTranslations('common.footer');

  if (hasOwnShell(pathname)) return null;

  const year = new Date().getFullYear();

  return (
    <footer className={styles.footer}>
      <div className={styles.inner}>
        {onSubscribe ? <SignupForm onSubscribe={onSubscribe} /> : null}
        <div className={styles.row}>
          <nav aria-label={t('socialAria')}>
            <ul className={styles.links}>
              <li>
                <Link href="/dashboard?create=1">{tNav('createCv')}</Link>
              </li>
              <li>
                <Link href="/templates">{tNav('templates')}</Link>
              </li>
              <li>
                <Link href="/blog">{tNav('blog')}</Link>
              </li>
              <li>
                <a href={SOURCE_URL} target="_blank" rel="noopener noreferrer">
                  {t('github')}
                </a>
              </li>
            </ul>
          </nav>
          <p className={styles.copyright}>
            © {year > SINCE ? `${SINCE}–${year}` : SINCE} {t('company')}
          </p>
        </div>
        <ShutterWordmark word="KASSA" shutterAt={2} />
      </div>
    </footer>
  );
}
