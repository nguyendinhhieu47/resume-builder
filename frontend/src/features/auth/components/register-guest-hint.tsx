'use client';

import React, { useSyncExternalStore } from 'react';
import { useTranslations } from 'next-intl';
import { InfoTooltip } from '@/components';
import {
  getClientSessionSnapshot,
  getServerSessionSnapshot,
  subscribeClientSession,
} from '@/lib/auth/client-session';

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
    <InfoTooltip
      icon="info"
      title={t('guestUpgradeTitle')}
      content={t('guestUpgradeNotice')}
      align="right"
    />
  );
}
