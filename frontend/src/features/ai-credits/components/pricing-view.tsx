/**
 * @file pricing-view.tsx
 * @description The public pricing page: what is free, the packs, and short answers. It must not
 * load React Aria or the editor.
 */

'use client';

import { useSearchParams } from 'next/navigation';
import { ArrowLeft, Check, Gift, Plus, Sparkles } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';

import { Card } from '@/components/card';
import { LinkButton } from '@/components/link-button';
import { Shape } from '@/components/shape';
import { cx } from '@/lib/cx';

import { useCredits } from '../hooks/use-credits';
import { useShop } from '../hooks/use-shop';
import { FREE_CREDITS } from '../lib/free-credits';
import { formatVnd } from '../lib/money';
import { shopMode } from '../lib/shop';
import { backLabel, returnPath } from '../lib/shop-paths';
import { CreditBadge } from './credit-badge';
import { PackList } from './pack-list';
import { PricingQuestions } from './pricing-questions';
import styles from './pricing-view.module.css';

const FREE = ['documents', 'templates', 'pdf', 'score', 'share', 'tracker', 'ownKey', 'agents'] as const;

export function PricingView() {
  const t = useTranslations('billing.pricing');
  const tOrder = useTranslations('billing.order');
  const { shop } = useShop();
  const from = returnPath(useSearchParams().get('from'));
  // Without credits here, nothing is said about them. Not known yet, or not to be found out: it is.
  const hasCredits = !shop || !['off', 'unlimited'].includes(shopMode(shop));

  return (
    <div className={styles.page}>
      <header>
        {from ? (
          <LinkButton href={from} variant="text" icon={<ArrowLeft />} className={styles.back}>
            {tOrder(backLabel(from))}
          </LinkButton>
        ) : null}
        <div className={styles.hero}>
          <div>
            <h1 className={styles.title}>
              {t('title')} {hasCredits ? <span className={styles.accent}>{t('titleCredits')}</span> : null}
            </h1>
            {hasCredits ? <p className={styles.lead}>{t('leadCredits')}</p> : null}
          </div>
          <Art />
        </div>
      </header>

      <div className={cx(styles.offers, hasCredits && styles.sideBySide)}>
        <FreeCard />
        <CreditsCard hasCredits={hasCredits} />
      </div>

      {hasCredits ? <PricingQuestions supportEmail={shop?.supportEmail ?? null} /> : null}
    </div>
  );
}

function Art() {
  const locale = useLocale();
  return (
    <div className={styles.art} aria-hidden="true">
      <Shape name="clover" size={176} className={styles.zero}>
        {formatVnd(0, locale)}
      </Shape>
      <span data-status="success">
        <Shape name="flower" size={120} className={styles.check}>
          <Check />
        </Shape>
      </span>
      <span data-status="letter">
        <Shape name="cookie" size={108} className={styles.sparkles}>
          <Sparkles />
        </Shape>
      </span>
    </div>
  );
}

function FreeCard() {
  const t = useTranslations('billing.pricing');
  const tNav = useTranslations('common.nav');
  const locale = useLocale();

  return (
    <Card className={cx(styles.card, styles.free)}>
      <section className={styles.content} aria-labelledby="pricing-free">
        <div>
          <h2 id="pricing-free" className={styles.heading}>
            {t('freeTitle')}
          </h2>
          <p className={styles.price}>{formatVnd(0, locale)}</p>
          <p>{t('freeText')}</p>
        </div>
        <ul className={styles.freeList} data-status="success">
          {FREE.map((item) => (
            <li key={item}>
              <Check aria-hidden="true" />
              {t(`free.${item}`)}
            </li>
          ))}
        </ul>
        <LinkButton href="/dashboard?create=1" variant="tonal" size="l" icon={<Plus />} className={styles.create}>
          {tNav('createCv')}
        </LinkButton>
      </section>
    </Card>
  );
}

function CreditsCard({ hasCredits }: { hasCredits: boolean }) {
  const t = useTranslations('billing.pricing');
  const { overview, access } = useCredits();
  // Whoever has confirmed an address has had the gift, or reads on the page of the credits why not.
  const canGetGift = access === 'off' || access === 'guest' || access === 'unconfirmed';

  return (
    <Card className={cx(styles.card, hasCredits && styles.credits)}>
      <section className={styles.content} aria-labelledby="pricing-credits">
        <div>
          <div className={styles.headingRow}>
            <h2 id="pricing-credits" className={styles.heading}>
              {t('creditsTitle')}
            </h2>
            <CreditBadge overview={overview} />
          </div>
          {hasCredits ? <p className={styles.text}>{t('creditsText')}</p> : null}
        </div>
        {hasCredits && canGetGift ? (
          <div className={styles.gift} data-status="letter">
            <Shape name="cookie" size={48} className={styles.giftShape}>
              <Gift aria-hidden="true" />
            </Shape>
            <p>{t.rich('gift', { count: FREE_CREDITS, b: (chunks) => <b>{chunks}</b> })}</p>
          </div>
        ) : null}
        <PackList page="/pricing" />
      </section>
    </Card>
  );
}
