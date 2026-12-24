'use client';

import { ArrowLeft, FileText, RefreshCw } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { Button } from '@/components/button';
import { LinkButton } from '@/components/link-button';

import styles from './letter-status.module.css';

interface LetterMissingProps {
  onRetry: () => void;
  /** Opens the copy this browser still has. */
  onOpenDraft?: () => void;
  backHref: string;
}

/** Instead of the editor when the letter cannot be read: editing would overwrite it unseen. */
export function LetterMissing({ onRetry, onOpenDraft, backHref }: LetterMissingProps) {
  const t = useTranslations('workspace.coverLetter');

  return (
    <div className={styles.missing}>
      <h1 className={styles.title}>{t('missingTitle')}</h1>
      <p className={styles.text}>{t(onOpenDraft ? 'missingTextDraft' : 'missingText')}</p>
      <div className={styles.actions}>
        {onOpenDraft ? (
          <Button icon={<FileText />} onPress={onOpenDraft}>
            {t('openDraft')}
          </Button>
        ) : null}
        <Button variant={onOpenDraft ? 'tonal' : 'filled'} icon={<RefreshCw />} onPress={onRetry}>
          {t('retry')}
        </Button>
        <LinkButton variant="text" href={backHref} icon={<ArrowLeft />}>
          {t('backDashboard')}
        </LinkButton>
      </div>
    </div>
  );
}
