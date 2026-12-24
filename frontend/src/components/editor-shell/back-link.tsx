'use client';

import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';

import { cx } from '@/lib/cx';

import styles from './back-link.module.css';

export interface EditorBack {
  href: string;
  label: string;
}

/** The round way out of an editor: in the rail on wide screens, in the top bar on narrow ones. */
export function BackLink({ back, className }: { back: EditorBack; className?: string }) {
  return (
    <Link href={back.href} className={cx(styles.back, className)} aria-label={back.label} title={back.label}>
      <ArrowLeft aria-hidden="true" />
    </Link>
  );
}
