/**
 * @file layout.tsx
 * @description Layout for the (auth) Route Group: a brand panel beside the form from 900px,
 * the form alone below.
 */

import React from 'react';
import { Check } from 'lucide-react';
import { getTranslations } from 'next-intl/server';

import { LogoMark } from '@/components/logo-mark';
import { Shape } from '@/components/shape';
import { ScopedIntlProvider } from '@/i18n/scoped-intl-provider';

import styles from './auth-layout.module.css';

const PROMISES = ['asideSync', 'asideKeep', 'asideFree'] as const;

export default async function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const t = await getTranslations('workspace.auth');

  return (
    <ScopedIntlProvider namespaces={['workspace.auth']}>
      <div className={styles.auth}>
        <aside className={styles.aside}>
          <span className={styles.logo} aria-hidden="true">
            <LogoMark />
          </span>
          <Shape name="flower" size={300} className={styles.shape} />
          <p className={styles.asideTitle}>{t('asideTitle')}</p>
          <ul className={styles.promises}>
            {PROMISES.map((key) => (
              <li key={key}>
                <Check aria-hidden="true" />
                <span>{t(key)}</span>
              </li>
            ))}
          </ul>
        </aside>
        <div className={styles.column}>
          <div className={styles.content}>{children}</div>
        </div>
      </div>
    </ScopedIntlProvider>
  );
}
