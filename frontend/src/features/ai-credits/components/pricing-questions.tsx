'use client';

import type { ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { FREE_CREDITS } from '../lib/free-credits';
import styles from './pricing-questions.module.css';
import supportStyles from './support-line.module.css';

const QUESTIONS = ['credit', 'gift', 'expiry', 'renewal', 'failure', 'data'] as const;

/** Short answers about the credits, and whom to write to. */
export function PricingQuestions({ supportEmail }: { supportEmail: string | null }) {
  const t = useTranslations('billing.pricing');

  return (
    <section className={styles.questions} aria-labelledby="pricing-questions">
      <div>
        <h2 id="pricing-questions" className={styles.heading}>
          {t('questionsTitle')}
        </h2>
        {supportEmail ? (
          <div className={styles.help}>
            <h3 className={styles.helpTitle}>{t('questions.help')}</h3>
            <p>
              {t.rich('questions.helpAnswer', {
                email: supportEmail,
                mail: (chunks: ReactNode) => (
                  <a className={supportStyles.mail} href={`mailto:${supportEmail}`}>
                    {chunks}
                  </a>
                ),
              })}
            </p>
          </div>
        ) : null}
      </div>
      <div className={styles.list}>
        {QUESTIONS.map((question, index) => (
          <details key={question} className={styles.question} open={index === 0}>
            <summary className={styles.summary}>
              <h3 className={styles.title}>{t(`questions.${question}`, { count: FREE_CREDITS })}</h3>
              <ChevronDown aria-hidden="true" />
            </summary>
            <p className={styles.answer}>{t(`questions.${question}Answer`, { count: FREE_CREDITS })}</p>
          </details>
        ))}
      </div>
    </section>
  );
}
