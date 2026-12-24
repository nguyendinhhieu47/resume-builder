'use client';

import { LogIn } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { LinkButton } from '@/components/link-button';
import { focusOnAttach } from './focus';
import styles from './session-ended.module.css';

export function SessionEnded({ redirectTo }: { redirectTo: string }) {
  const t = useTranslations('workspace.integrations');
  return (
    // What had focus is gone with the session, so the notice takes it.
    <div className={styles.notice} role="alert" tabIndex={-1} ref={focusOnAttach}>
      <p>{t('sessionEnded')}</p>
      <LinkButton href={`/login?redirectTo=${encodeURIComponent(redirectTo)}`} icon={<LogIn />}>
        {t('signIn')}
      </LinkButton>
    </div>
  );
}
