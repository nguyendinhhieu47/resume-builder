'use client';

import { useTranslations } from 'next-intl';

import { Button } from '@/components/button';

import styles from './letter-unsent-note.module.css';

/** Says that this device has another, unsent text of the open letter, and opens it. */
export function LetterUnsentNote({ onOpen }: { onOpen: () => void }) {
  const t = useTranslations('workspace.coverLetter');
  return (
    <div className={styles.note} role="status">
      <p className={styles.text}>{t('unsentText')}</p>
      <Button variant="text" onPress={onOpen}>
        {t('openUnsent')}
      </Button>
    </div>
  );
}
