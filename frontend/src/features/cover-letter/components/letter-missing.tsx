'use client';

import { ArrowLeft, FileText, LogIn, RefreshCw } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { Button } from '@/components/button';
import { LinkButton } from '@/components/link-button';

import styles from './letter-status.module.css';

interface LetterMissingProps {
  onRetry: () => void;
  /** Opens the copy this browser still has. */
  onOpenDraft?: () => void;
  /** Left out when an account is signed in. */
  signInHref?: string;
  backHref: string;
}

/** Instead of the editor when the letter cannot be read: editing would overwrite it unseen. */
export function LetterMissing({ onRetry, onOpenDraft, signInHref, backHref }: LetterMissingProps) {
  const t = useTranslations('workspace.coverLetter');

  const text = onOpenDraft ? 'missingTextDraft' : signInHref ? 'missingTextSignedOut' : 'missingText';

  return (
    <div className={styles.missing}>
      <h1 className={styles.title}>{t('missingTitle')}</h1>
      <p className={styles.text}>{t(text)}</p>
      <div className={styles.actions}>
        {onOpenDraft ? (
          <Button icon={<FileText />} onPress={onOpenDraft}>
            {t('openDraft')}
          </Button>
        ) : null}
        {signInHref ? (
          <LinkButton variant={onOpenDraft ? 'tonal' : 'filled'} href={signInHref} icon={<LogIn />}>
            {t('signIn')}
          </LinkButton>
        ) : null}
        <Button variant={onOpenDraft || signInHref ? 'tonal' : 'filled'} icon={<RefreshCw />} onPress={onRetry}>
          {t('retry')}
        </Button>
        <LinkButton variant="text" href={backHref} icon={<ArrowLeft />}>
          {t('backDashboard')}
        </LinkButton>
      </div>
    </div>
  );
}
