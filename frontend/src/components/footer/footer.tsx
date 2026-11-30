'use client';

import React from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useTheme } from '@/lib/theme';
import ShutterGlyphFooter from '@/components/ui/shutter-glyph-footer';

export function Footer() {
  const pathname = usePathname();
  const router = useRouter();
  const { theme } = useTheme();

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

  const isLight = theme === 'light';

  return (
    <ShutterGlyphFooter
      brand="KASSA"
      wordmark="KASSA"
      shutterAt={2}
      company="EzCV · ATS CV Builder"
      since={2026}
      background={isLight ? '#f4f4f5' : '#08080a'}
      ink={isLight ? '#09090b' : '#f4f4f5'}
      signupLabel="Get ATS resume tips & product updates"
      placeholder="Email address"
      socials={[
        { label: 'Create CV', href: '/dashboard?create=1' },
        { label: 'Templates', href: '/templates' },
        { label: 'Blog', href: '/blog' },
      ]}
      legal={[
        { label: 'GitHub', href: 'https://github.com/nguyendinhhieu47/resume-builder' },
        { label: 'Privacy Policy', href: '#' },
        { label: 'Terms & Conditions', href: '#' },
      ]}
      onLinkClick={(_label, href) => {
        if (href && href.startsWith('/')) {
          router.push(href);
        }
      }}
    />
  );
}
