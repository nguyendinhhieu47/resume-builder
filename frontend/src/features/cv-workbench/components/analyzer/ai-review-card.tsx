import { useTranslations } from 'next-intl';
import { Check, Sparkles } from 'lucide-react';

import { Badge } from '@/components/badge';
import { Button } from '@/components/button';

import type { UseCvBuilderReturn } from '../../hooks/use-cv-builder';
import { isReviewOutdated, type ReviewEntry } from '../../lib/ai-review';
import { NoteCard } from './note-card';
import styles from './ai-review-card.module.css';

/** The server hands the AI this many bytes of a job description. */
const JD_BYTES_READ_BY_AI = 4000;

interface AiReviewCardProps {
  builder: UseCvBuilderReturn;
  entry: ReviewEntry | undefined;
  onRun: () => void;
}

/** What the AI thinks of the CV as a whole; what it wants fixed is in the list above. */
export function AiReviewCard({ builder, entry, onRun }: AiReviewCardProps) {
  const t = useTranslations('workbench.check');
  const { review, input, isRunning = false, hasFailed = false } = entry ?? {};
  const isAiReview = review?.mode === 'hybrid';
  const isOutdated =
    review !== undefined && input !== undefined && isReviewOutdated(input, builder.cv.content, builder.targetJd);

  let status = '';
  if (isRunning) status = t('aiRunning');
  else if (hasFailed) status = t('aiFailed');
  else if (review && !isAiReview) status = t(input?.provider === 'builtin' ? 'aiNotConnected' : 'aiNoAnswer');
  else if (review) status = review.issues.length ? t('aiFound', { count: review.issues.length }) : t('aiFoundNone');

  return (
    <NoteCard icon={<Sparkles />} title={t('aiTitle')}>
      {isAiReview ? null : <p>{t('aiIntro')}</p>}
      {isAiReview ? (
        <>
          <ul className={styles.scores}>
            {review.aiScore == null ? null : (
              <li>
                <Badge status="neutral">
                  {t('aiScore')} {review.aiScore}/100
                </Badge>
              </li>
            )}
            <li>
              <Badge status="neutral">
                {t('aiCombined')} {review.combinedScore}/100
              </Badge>
            </li>
          </ul>
          {review.summary ? <p className={styles.summary}>{review.summary}</p> : null}
          {review.strengths.length > 0 ? (
            <div>
              <h4 className={styles.strengthsTitle}>{t('aiStrengths')}</h4>
              <ul className={styles.strengths}>
                {review.strengths.map((strength, index) => (
                  <li key={index}>
                    <Check aria-hidden="true" />
                    <span>{strength}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </>
      ) : null}
      <p role="status" className={styles.status}>
        {status}
      </p>
      {isOutdated && !isRunning ? <p>{t('aiOutdated')}</p> : null}
      {isAiReview ? <p>{t('aiCombinedHint', { score: review.atsScore })}</p> : null}
      {new TextEncoder().encode(builder.targetJd).length > JD_BYTES_READ_BY_AI ? <p>{t('aiLongJd')}</p> : null}
      <div className={styles.actions}>
        <Button variant="tonal" icon={<Sparkles />} isLoading={isRunning} onPress={onRun}>
          {t(isAiReview ? 'aiRerun' : 'aiRun')}
        </Button>
        {review && !isAiReview ? (
          <Button variant="text" onPress={() => builder.setViewMode('ai')}>
            {t('aiSettings')}
          </Button>
        ) : null}
      </div>
    </NoteCard>
  );
}
