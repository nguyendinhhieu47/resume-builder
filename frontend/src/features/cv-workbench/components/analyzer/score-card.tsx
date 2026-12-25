import { useTranslations } from 'next-intl';

import { Card } from '@/components/card';
import { Shape } from '@/components/shape';

import { LEVEL_ICON, LEVEL_LABEL, scoreLevel } from './score-level';
import styles from './score-card.module.css';

interface ScoreCardProps {
  /** The number the top bar shows. */
  score: number;
  issueCount: number;
  /** The score takes a job description into account. */
  hasJd: boolean;
}

export function ScoreCard({ score, issueCount, hasJd }: ScoreCardProps) {
  const t = useTranslations('workbench.check');
  const level = scoreLevel(score);
  const Icon = LEVEL_ICON[level];

  return (
    <Card status={level} className={styles.card}>
      <Shape name="cookie" size={104} className={styles.shape}>
        <span className={styles.score} role="img" aria-label={t('scoreLabel', { score })}>
          {score}
        </span>
      </Shape>
      <div className={styles.text}>
        <h2 className={styles.level}>
          <Icon aria-hidden="true" />
          <span>{t(LEVEL_LABEL[level])}</span>
        </h2>
        <p>{issueCount > 0 ? t('scoreTodo', { count: issueCount }) : t('scoreDone')}</p>
        <p>{t(hasJd ? 'scoreWithJd' : 'scoreWithoutJd')}</p>
      </div>
    </Card>
  );
}
