/**
 * @file pricing-view.tsx
 * @description The public pricing page: what is free, the packs, and short answers. It must not
 * load React Aria or the editor.
 */

'use client';

import type { ReactNode } from 'react';
import { useSearchParams } from 'next/navigation';
import { ArrowLeft, Check } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { Card } from '@/components/card';
import { LinkButton } from '@/components/link-button';

import { useCredits } from '../hooks/use-credits';
import { useShop } from '../hooks/use-shop';
import { FREE_CREDITS } from '../lib/free-credits';
import { shopMode } from '../lib/shop';
import { backLabel, returnPath } from '../lib/shop-paths';
import { CreditBadge } from './credit-badge';
import { PackList } from './pack-list';
import styles from './pricing-view.module.css';
import supportStyles from './support-line.module.css';

const FREE = ['documents', 'templates', 'pdf', 'score', 'share', 'tracker', 'ownKey', 'agents'] as const;
const QUESTIONS = ['credit', 'expiry', 'renewal', 'failure', 'data'] as const;

export function PricingView() {
  const t = useTranslations('billing.pricing');
  const tOrder = useTranslations('billing.order');
  const { shop } = useShop();
  const { overview } = useCredits();
  const from = returnPath(useSearchParams().get('from'));
  // Without credits here, nothing is said about them. Not known yet, or not to be found out: it is.
  const hasCredits = !shop || !['off', 'unlimited'].includes(shopMode(shop));
  const supportEmail = shop?.supportEmail;

  return (
    <div className={styles.page}>
      <header>
        {from ? (
          <LinkButton href={from} variant="text" icon={<ArrowLeft />} className={styles.back}>
            {tOrder(backLabel(from))}
          </LinkButton>
        ) : null}
        <h1 className={styles.title}>{t('title')}</h1>
        <p className={styles.lead}>
          {t('lead')} {hasCredits ? t('leadCredits') : null}
        </p>
      </header>

      <Card className={styles.free} status="success">
        <section aria-labelledby="pricing-free">
          <h2 id="pricing-free" className={styles.heading}>
            {t('freeTitle')}
          </h2>
          <ul className={styles.freeList}>
            {FREE.map((item) => (
              <li key={item}>
                <Check aria-hidden="true" />
                {t(`free.${item}`)}
              </li>
            ))}
          </ul>
        </section>
      </Card>

      <section className={styles.section} aria-labelledby="pricing-credits">
        <div className={styles.headingRow}>
          <h2 id="pricing-credits" className={styles.heading}>
            {t('creditsTitle')}
          </h2>
          <CreditBadge overview={overview} />
        </div>
        {hasCredits ? <p className={styles.text}>{t('creditsText', { count: FREE_CREDITS })}</p> : null}
        <PackList page="/pricing" headingLevel="h3" />
      </section>

      {hasCredits ? (
        <section className={styles.section} aria-labelledby="pricing-questions">
          <h2 id="pricing-questions" className={styles.heading}>
            {t('questionsTitle')}
          </h2>
          <div className={styles.questions}>
            {QUESTIONS.map((question) => (
              <Question key={question} title={t(`questions.${question}`)}>
                {t(`questions.${question}Answer`)}
              </Question>
            ))}
            {supportEmail ? (
              <Question title={t('questions.help')}>
                {t.rich('questions.helpAnswer', {
                  email: supportEmail,
                  mail: (chunks) => (
                    <a className={supportStyles.mail} href={`mailto:${supportEmail}`}>
                      {chunks}
                    </a>
                  ),
                })}
              </Question>
            ) : null}
          </div>
        </section>
      ) : null}
    </div>
  );
}

function Question({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <h3 className={styles.question}>{title}</h3>
      <p className={styles.text}>{children}</p>
    </div>
  );
}
