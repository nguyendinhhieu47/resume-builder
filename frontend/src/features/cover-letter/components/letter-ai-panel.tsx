'use client';

import { Info, Sparkles, Undo2 } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { Shape } from '@/components/shape';
import { TextField } from '@/components/text-field';
import { AiNotices, costsCredit, CreditBadge, CreditCost } from '@/features/ai-credits';
import { ProviderPicker } from '@/features/ai-provider-picker';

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
  const tCredits = useTranslations('credits');
  const { choice, failure } = actions;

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
      <div className={styles.choice}>
        <ProviderPicker choice={choice} />
        {choice.settings.provider === 'ezcv' ? <CreditBadge overview={choice.credits.overview} /> : null}
      </div>
      <AiNotices choice={choice} failure={failure} isRunning={actions.isDrafting} />
      <Button
        icon={<Sparkles />}
        isLoading={actions.isDrafting}
        aria-describedby={costsCredit(choice) ? 'letter-ai-cost' : undefined}
        onPress={() => void actions.draftWithAi(jobDescription)}
      >
        {t('generateDraft')}
      </Button>
      <CreditCost choice={choice} id="letter-ai-cost" className={styles.hint} />
      <p role="status" className={styles.hint}>
        {actions.isShortened ? tCredits('notices.inputShortened') : null}
      </p>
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
