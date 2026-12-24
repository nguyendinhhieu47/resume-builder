'use client';

import type { ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import { FileQuestion, WifiOff } from 'lucide-react';

import { Button } from '@/components/button';
import { LinkButton } from '@/components/link-button';

import styles from './public-viewer.module.css';

function ViewerMessage({
  icon,
  title,
  text,
  children,
}: {
  icon: ReactNode;
  title: string;
  text: string;
  children: ReactNode;
}) {
  return (
    <div className={styles.message}>
      <div className={styles.card} role="alert">
        {icon}
        <h1 className={styles.messageTitle}>{title}</h1>
        <p className={styles.messageText}>{text}</p>
        {children}
      </div>
    </div>
  );
}

export function NotFoundMessage() {
  const t = useTranslations('workspace.publicViewer');
  return (
    <ViewerMessage
      icon={<FileQuestion className={styles.icon} aria-hidden="true" />}
      title={t('notFoundTitle')}
      text={t('notFoundError')}
    >
      <LinkButton href="/" size="l" className={styles.wide}>
        {t('backToHome')}
      </LinkButton>
      <LinkButton href="/dashboard?create=1" variant="text">
        {t('createOwn')}
      </LinkButton>
    </ViewerMessage>
  );
}

export function NetworkMessage({ isBusy, onRetry }: { isBusy: boolean; onRetry: () => void }) {
  const t = useTranslations('workspace.publicViewer');
  return (
    <ViewerMessage
      icon={<WifiOff className={styles.icon} aria-hidden="true" />}
      title={t('networkTitle')}
      text={t('networkDesc')}
    >
      <Button size="l" isLoading={isBusy} onPress={onRetry} className={styles.wide}>
        {t('retry')}
      </Button>
      <LinkButton href="/" variant="text">
        {t('backToHome')}
      </LinkButton>
    </ViewerMessage>
  );
}
