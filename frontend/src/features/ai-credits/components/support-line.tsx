'use client';

import { useTranslations } from 'next-intl';

import styles from './support-line.module.css';

/** Whom to write to about an order, and what to name. */
export function SupportLine({ email, code }: { email: string | null; code: string }) {
  const t = useTranslations('billing');
  if (!email) return t('supportUnknown', { code });
  return t.rich('support', {
    email,
    code,
    mail: (chunks) => (
      <a className={styles.mail} href={`mailto:${email}?subject=${encodeURIComponent(code)}`}>
        {chunks}
      </a>
    ),
  });
}
