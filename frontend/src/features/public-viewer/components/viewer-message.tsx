'use client';

import type { ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import { FileQuestion, FileX, Hourglass, WifiOff } from 'lucide-react';

import { LinkButton } from '@/components/link-button';
import { NativeButton } from '@/components/native-button';

import styles from './public-viewer.module.css';

function ViewerMessage({
  icon,
  title,
  text,
  announcement = 0,
  children,
}: {
  icon: ReactNode;
  title: string;
  text: string;
  /** A new number mounts the alert again, so the same words are read again. */
  announcement?: number;
  children: ReactNode;
}) {
  return (
    <div className={styles.message}>
      <div className={styles.card}>
        {icon}
        <div key={announcement} role="alert" className={styles.words}>
          <h1 className={styles.messageTitle}>{title}</h1>
          <p className={styles.messageText}>{text}</p>
        </div>
        {children}
      </div>
    </div>
  );
}

/** For a link that will not open however often it is tried. */
function DeadEnd({ icon, title, text }: { icon: ReactNode; title: string; text: string }) {
  const t = useTranslations('workspace.publicViewer');
  return (
    <ViewerMessage icon={icon} title={title} text={text}>
      <LinkButton href="/" size="l" className={styles.wide}>
        {t('backToHome')}
      </LinkButton>
      <LinkButton href="/dashboard?create=1" variant="text">
        {t('createOwn')}
      </LinkButton>
    </ViewerMessage>
  );
}

export function NotFoundMessage() {
  const t = useTranslations('workspace.publicViewer');
  return (
    <DeadEnd
      icon={<FileQuestion className={styles.icon} aria-hidden="true" />}
      title={t('notFoundTitle')}
      text={t('notFoundError')}
    />
  );
}

export function UnreadableMessage() {
  const t = useTranslations('workspace.publicViewer');
  return (
    <DeadEnd
      icon={<FileX className={styles.icon} aria-hidden="true" />}
      title={t('unreadableTitle')}
      text={t('unreadableDesc')}
    />
  );
}

export function NetworkMessage({
  messageKey,
  attempt,
  isBusy,
  onRetry,
}: {
  messageKey: 'networkDesc' | 'busyDesc';
  attempt: number;
  isBusy: boolean;
  onRetry: () => void;
}) {
  const t = useTranslations('workspace.publicViewer');
  // The server answered "later": nothing is wrong with the visitor's connection.
  const Icon = messageKey === 'busyDesc' ? Hourglass : WifiOff;
  return (
    <ViewerMessage
      icon={<Icon className={styles.icon} aria-hidden="true" />}
      title={t('networkTitle')}
      text={t(messageKey)}
      announcement={attempt}
    >
      <NativeButton size="l" isLoading={isBusy} onClick={onRetry} className={styles.wide}>
        {t('retry')}
      </NativeButton>
      <LinkButton href="/" variant="text">
        {t('backToHome')}
      </LinkButton>
    </ViewerMessage>
  );
}
