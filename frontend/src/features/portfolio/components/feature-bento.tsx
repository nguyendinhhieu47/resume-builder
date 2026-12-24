import { Download, ShieldCheck } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { Card } from '@/components/card';
import { Shape } from '@/components/shape';
// Not through the feature's index: that would send the whole editor to the home page.
import { evaluateAtsCompliance } from '@/features/cv-workbench/lib/ats-evaluator';
import { SAMPLE_CV_DATA } from '@/features/cv-workbench/lib/sample-data';
import { cx } from '@/lib/cx';

import { EXAMPLE_MISSING_SKILLS } from '../lib/showcase';
import styles from './feature-bento.module.css';

/** The editor's own score for the CV on the hero's sheets. */
const SAMPLE_SCORE = evaluateAtsCompliance(SAMPLE_CV_DATA).score;

export function FeatureBento() {
  const t = useTranslations('editorial.features');
  const tOwnership = useTranslations('editorial.ownership');

  return (
    <div className={styles.bento}>
      <Card className={cx(styles.card, styles.wide, styles.review)}>
        <Shape name="cookie" size={96} className={styles.score}>
          <span aria-hidden="true">{SAMPLE_SCORE}</span>
        </Shape>
        <div className={styles.words}>
          <h2 className={styles.title}>{t('reviewTitle')}</h2>
          <p className={styles.text}>{t('reviewText')}</p>
          <p className={styles.note}>{t('reviewSample', { score: SAMPLE_SCORE })}</p>
        </div>
      </Card>

      <Card status="warning" className={styles.card}>
        <h2 className={styles.title}>{t('matchTitle')}</h2>
        <p className={styles.text}>{t('matchText')}</p>
        <ul className={styles.skills} aria-label={t('matchExamples')}>
          {EXAMPLE_MISSING_SKILLS.map((skill) => (
            <li key={skill}>
              <span aria-hidden="true">+ </span>
              {skill}
            </li>
          ))}
        </ul>
      </Card>

      <Card status="success" className={styles.card}>
        <Download className={styles.icon} aria-hidden="true" />
        <h2 className={styles.title}>{t('pdfTitle')}</h2>
        <p className={styles.text}>{t('pdfText')}</p>
      </Card>

      <Card className={cx(styles.card, styles.wide, styles.ownership)}>
        <Shape name="clover" size={96} className={styles.shield}>
          <ShieldCheck aria-hidden="true" />
        </Shape>
        <div className={styles.words}>
          <h2 className={styles.title}>{tOwnership('title')}</h2>
          <p className={styles.text}>{tOwnership('text')}</p>
        </div>
      </Card>
    </div>
  );
}
