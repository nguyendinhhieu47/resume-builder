import { useTranslations } from 'next-intl';

import { RichTooltip } from '@/components/tooltip';

import type { AtsEvaluationResult } from '../../lib/ats-evaluator';
import { SCORE_WEIGHTS } from '../../lib/ats-evaluator';
import { LEVEL_ICON, LEVEL_LABEL, scoreLevel } from './score-level';
import styles from './metric-grid.module.css';

const METRICS = [
  { id: 'parseability', label: 'metricContact', how: 'howContact' },
  { id: 'xyzFormula', label: 'metricContent', how: 'howContent' },
  { id: 'keywordMatch', label: 'metricKeywords', how: 'howKeywords' },
] as const;

/** The three numbers the score is made of, and how. */
export function MetricGrid({ breakdown }: { breakdown: AtsEvaluationResult['breakdown'] }) {
  const t = useTranslations('workbench.check');

  return (
    <section aria-labelledby="check-metrics">
      <div className={styles.header}>
        <h3 id="check-metrics" className={styles.title}>
          {t('metricsTitle')}
        </h3>
        <RichTooltip
          title={t('howTitle')}
          triggerLabel={t('howTitle')}
          content={
            <div className={styles.how}>
              {METRICS.map(({ id, how }) => (
                <p key={id}>{t(how, { weight: Math.round(SCORE_WEIGHTS[id] * 100) })}</p>
              ))}
              <p>{t('howNote')}</p>
            </div>
          }
        />
      </div>
      <ul className={styles.grid}>
        {METRICS.map(({ id, label }) => {
          const value = breakdown[id];
          const level = scoreLevel(value);
          const Icon = LEVEL_ICON[level];
          return (
            <li key={id} className={styles.metric} data-status={level}>
              <span className={styles.spoken}>
                {t('metricValue', { label: t(label), value, level: t(LEVEL_LABEL[level]) })}
              </span>
              <span className={styles.value} aria-hidden="true">
                {value}
                <Icon />
              </span>
              <span className={styles.label} aria-hidden="true">
                {t(label)}
              </span>
              <span className={styles.track} aria-hidden="true">
                <span className={styles.fill} style={{ width: `${value}%` }} />
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
