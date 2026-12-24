'use client';

import React from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useTheme } from '@/lib/theme';
import ShutterGlyphFooter, { FOOTER_COLORS } from '@/components/ui/shutter-glyph-footer';

export function Footer() {
  const pathname = usePathname();
  const router = useRouter();
  const { theme } = useTheme();
  const tNav = useTranslations('common.nav');
  const tFooter = useTranslations('common.footer');

  // Hide footer on dedicated workspace and interactive workbench shells
  if (
    pathname.startsWith('/dashboard') ||
    pathname.startsWith('/applications') ||
    pathname.startsWith('/settings') ||
    pathname.startsWith('/cv-builder') ||
    pathname.startsWith('/cover-letter-builder')
  ) {
    return null;
  }

  const colors = FOOTER_COLORS[theme];

  return (
    <ShutterGlyphFooter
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
      legalAriaLabel={tFooter('legalAria')}
      socials={[
        { label: tNav('createCv'), href: '/dashboard?create=1' },
        { label: tNav('templates'), href: '/templates' },
        { label: tNav('blog'), href: '/blog' },
      ]}
      legal={[
        { label: tFooter('github'), href: 'https://github.com/nguyendinhhieu47/resume-builder' },
        { label: tFooter('privacy'), href: '#' },
        { label: tFooter('terms'), href: '#' },
      ]}
      onLinkClick={(_label, href) => {
        if (href && href.startsWith('/')) {
          router.push(href);
        }
      }}
    />
  );
}
