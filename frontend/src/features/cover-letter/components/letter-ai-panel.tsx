'use client';

import { Info, Sparkles, Undo2 } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { Shape } from '@/components/shape';
import { TextField } from '@/components/text-field';

import type { LetterActions } from '../hooks/use-letter-actions';
import styles from './letter-ai-panel.module.css';

interface LetterAiPanelProps {
  jobDescription: string;
  onJobDescriptionChange: (text: string) => void;
  actions: LetterActions;
}

/** Writes a new draft of the letter, from the job post if there is one. */
export function LetterAiPanel({ jobDescription, onJobDescriptionChange, actions }: LetterAiPanelProps) {
  const t = useTranslations('workspace.coverLetter');

  return (
    <div className={styles.panel}>
      <Card status="letter" className={styles.hero}>
        <Shape name="soft-burst" size={64} className={styles.shape} />
        <h2 className={styles.title}>{t('aiTitle')}</h2>
      </Card>
      <TextField
        variant="outlined"
        multiline
        rows={7}
        hideLabel
        label={t('aiJobLabel')}
        placeholder={t('aiPlaceholder')}
        value={jobDescription}
        onChange={onJobDescriptionChange}
      />
      <Button
        icon={<Sparkles />}
        isLoading={actions.isDrafting}
        onPress={() => void actions.draftWithAi(jobDescription)}
      >
        {t('generateDraft')}
      </Button>
      <p className={styles.hint}>
        <Info aria-hidden="true" />
        {t('aiHint')}
      </p>
      {actions.restoreReplaced ? (
        <Button variant="tonal" icon={<Undo2 />} onPress={actions.restoreReplaced}>
          {t('restoreReplaced')}
        </Button>
      ) : null}
    </div>
  );
}
