'use client';

import { useTranslations } from 'next-intl';

import { Button } from '@/components/button';
import { countsCredits } from '@/features/ai-credits';

import type { LetterActions } from '../hooks/use-letter-actions';
import styles from './letter-unsent-note.module.css';

interface LetterDraftNoteProps {
  actions: LetterActions;
  /** Opens the panel that says why there is no draft. */
  onSeeWhy: () => void;
}

/** What became of a draft that was asked for before the letter was left or loaded again. */
export function LetterDraftNote({ actions, onSeeWhy }: LetterDraftNoteProps) {
  const t = useTranslations('workspace.coverLetter');
  const tCredits = useTranslations('credits');
  const { takeOffered, seeFailure, failure, choice } = actions;
  const credit = countsCredits(choice.credits) ? failure?.credit : undefined;

  return (
    // There before it says anything, so that screen readers hear it.
    <div role="status">
      {takeOffered ? (
        <div className={styles.note}>
          <p className={styles.text}>{t('draftWaiting')}</p>
          <Button variant="tonal" size="s" onPress={takeOffered}>
            {t('useDraft')}
          </Button>
        </div>
      ) : null}
      {seeFailure ? (
        <div className={styles.note}>
          <p className={styles.text}>
            {t('draftFailed')} {credit ? tCredits(`outcome.${credit}`) : null}
          </p>
          <Button
            variant="text"
            onPress={() => {
              seeFailure();
              onSeeWhy();
            }}
          >
            {t('draftSeeWhy')}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
