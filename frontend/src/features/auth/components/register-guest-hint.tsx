'use client';

import { useSyncExternalStore } from 'react';
import { Info } from 'lucide-react';
import { useTranslations } from 'next-intl';

import {
  getClientSessionSnapshot,
  getServerSessionSnapshot,
  subscribeClientSession,
} from '@/lib/auth/client-session';

import styles from './auth-form.module.css';

/** Tells a guest that signing up keeps their work. */
export function RegisterGuestHint() {
  const t = useTranslations('common.auth');
  const sessionUser = useSyncExternalStore(
    subscribeClientSession,
    getClientSessionSnapshot,
    getServerSessionSnapshot
  );

  if (!sessionUser?.isAnonymous) {
    return null;
  }

  return (
    <div className={styles.guestHint} data-status="info">
      <Info aria-hidden="true" />
      <p>
        <strong>{t('guestUpgradeTitle')}</strong>
        <span>{t('guestUpgradeNotice')}</span>
      </p>
    </div>
  );
}
