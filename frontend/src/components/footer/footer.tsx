'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';

import ShutterGlyphFooter, { FOOTER_COLORS } from '@/components/ui/shutter-glyph-footer';
import { useTheme } from '@/lib/theme';

import { hasOwnShell } from '../header/site-nav';
import styles from './footer.module.css';

const SOURCE_URL = 'https://github.com/nguyendinhhieu47/resume-builder';

/** The footer of the public pages, on the pages that show the site header. */
export function Footer() {
  const pathname = usePathname();
  const router = useRouter();
  const { theme } = useTheme();
  const tNav = useTranslations('common.nav');
  const tFooter = useTranslations('common.footer');

  if (hasOwnShell(pathname)) return null;

  const colors = FOOTER_COLORS[theme];

  return (
    <ShutterGlyphFooter
      className={styles.footer}
      brand="KASSA"
      wordmark="KASSA"
      shutterAt={2}
      company={tFooter('company')}
      since={2026}
      background={colors.background}
      ink={colors.ink}
      signupLabel={tFooter('signupLabel')}
      placeholder={tFooter('placeholder')}
      subscribeAriaLabel={tFooter('subscribeAria')}
      subscribedMessage={tFooter('subscribedMessage')}
      invalidEmailMessage={tFooter('invalidEmailMessage')}
      failedMessage={tFooter('failedMessage')}
      socialAriaLabel={tFooter('socialAria')}
      legalAriaLabel={tFooter('sourceAria')}
      socials={[
        { label: tNav('createCv'), href: '/dashboard?create=1' },
        { label: tNav('templates'), href: '/templates' },
        { label: tNav('blog'), href: '/blog' },
      ]}
      legal={[{ label: tFooter('github'), href: SOURCE_URL }]}
      onLinkClick={(_label, href) => {
        if (href?.startsWith('/')) router.push(href);
      }}
    />
  );
}
