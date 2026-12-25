/**
 * @file pack-list.tsx
 * @description The packs with their prices, and the way to buy one. Free of React Aria, for /pricing.
 */

'use client';

import { useEffect, useRef } from 'react';
import { useSearchParams } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';

import { Badge } from '@/components/badge';
import { Card } from '@/components/card';
import { LinkButton } from '@/components/link-button';
import { NativeButton } from '@/components/native-button';
import { DelayedSkeletonContainer, Skeleton } from '@/components/skeleton';
import type { Pack } from '@/contracts/billing.contract';
import { formatLocalizedDateTime } from '@/i18n/locales';
import { cx } from '@/lib/cx';

import { usePurchase, type PurchaseState } from '../hooks/use-purchase';
import { reloadShop, useShop } from '../hooks/use-shop';
import { knownPack } from '../lib/history-text';
import { formatVnd } from '../lib/money';
import type { PurchaseProblemKey } from '../lib/purchase';
import { shopMode, type ShopMode } from '../lib/shop';
import { returnPath, type ShopPage } from '../lib/shop-paths';
import { Notice } from './notice';
import styles from './pack-list.module.css';

export interface PackListProps {
  /** The page it is on, which a person comes back to after signing up. */
  page: ShopPage;
  /** The level of the packs' names. */
  headingLevel: 'h2' | 'h3';
}

export function PackList({ page, headingLevel }: PackListProps) {
  const { shop } = useShop();
  const purchase = usePurchase();
  const { problem } = purchase;
  const problemRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!problem) return;
    // The pack that was pressed can go away with the focus: with the problem, or with the packs
    // that are read again because of it.
    if (document.activeElement === document.body) problemRef.current?.focus({ preventScroll: true });
    problemRef.current?.scrollIntoView({ block: 'nearest' });
  }, [problem, shop]);

  return (
    <div className={styles.shop}>
      <Packs page={page} headingLevel={headingLevel} purchase={purchase} />
      {/* Always there, whatever became of the packs above. */}
      <div role="alert">
        {problem ? (
          <div ref={problemRef} tabIndex={-1} className={styles.problem}>
            <Problem problem={problem} />
          </div>
        ) : null}
      </div>
    </div>
  );
}

function Packs({ page, headingLevel, purchase }: PackListProps & { purchase: PurchaseState }) {
  const t = useTranslations('billing.shop');
  const tGeneral = useTranslations('common.general');
  const locale = useLocale();
  const { status, shop } = useShop();
  const search = useSearchParams();
  const chosen = search.get('pack');
  const from = returnPath(search.get('from'));

  if (!shop) {
    return (
      <>
        <div role="alert">
          {status === 'failed' ? (
            <Notice
              status="warning"
              action={
                <NativeButton size="s" onClick={() => void reloadShop()}>
                  {tGeneral('retry')}
                </NativeButton>
              }
            >
              {t('failed')}
            </Notice>
          ) : null}
        </div>
        {status === 'loading' ? (
          <DelayedSkeletonContainer className={styles.packs} ariaLabel={t('loading')}>
            {[0, 1, 2].map((index) => (
              <Skeleton key={index} height={236} radius={28} />
            ))}
          </DelayedSkeletonContainer>
        ) : null}
      </>
    );
  }

  const mode = shopMode(shop);
  if (mode === 'off' || mode === 'unlimited') return <Notice>{t(mode)}</Notice>;

  return (
    <>
      {mode === 'soon' ? <Notice>{t('soonText')}</Notice> : null}
      {mode === 'paused' ? (
        <Notice>{t('paused', { time: formatLocalizedDateTime(shop.resumesAt ?? '', locale) })}</Notice>
      ) : null}
      <ul className={styles.packs}>
        {shop.packs.map((pack) => (
          <PackCard
            key={pack.id}
            pack={pack}
            mode={mode}
            isChosen={mode === 'open' && pack.id === chosen}
            headingLevel={headingLevel}
            purchase={purchase}
            onBuy={() => purchase.buy(pack.id, { page, from })}
          />
        ))}
      </ul>
      {mode === 'open' ? (
        <p className={styles.terms}>
          {page === '/pricing' ? t('needsAccount') : null} {t('terms')}
        </p>
      ) : null}
    </>
  );
}

interface PackCardProps {
  pack: Pack;
  mode: ShopMode;
  /** Pressed before signing up or confirming the email address. */
  isChosen: boolean;
  headingLevel: PackListProps['headingLevel'];
  purchase: PurchaseState;
  onBuy: () => void;
}

function PackCard({ pack, mode, isChosen, headingLevel: Heading, purchase, onBuy }: PackCardProps) {
  const t = useTranslations('billing.shop');
  const tBilling = useTranslations('billing');
  const locale = useLocale();
  const ref = useRef<HTMLLIElement>(null);
  const known = knownPack(pack.id);
  const amount = tBilling('amount', { count: pack.credits });
  const name = known ? tBilling(`packs.${known}`) : amount;

  useEffect(() => {
    // The packs come after the page, so the browser could not scroll to it.
    if (isChosen) ref.current?.scrollIntoView({ block: 'center' });
  }, [isChosen]);

  return (
    <li ref={ref}>
      <Card className={cx(styles.pack, isChosen && styles.chosen)}>
        <div className={styles.head}>
          <Heading className={styles.name}>{name}</Heading>
          {isChosen ? <Badge>{t('chosen')}</Badge> : null}
          {mode === 'soon' ? <Badge status="neutral">{t('soon')}</Badge> : null}
        </div>
        <p className={styles.credits}>{amount}</p>
        <div className={styles.cost}>
          <p className={styles.price}>{formatVnd(pack.priceVnd, locale)}</p>
          <p className={styles.per}>{t('perCredit', { price: formatVnd(pack.priceVnd / pack.credits, locale) })}</p>
        </div>
        {mode === 'open' ? (
          <NativeButton
            variant={isChosen ? 'filled' : 'tonal'}
            className={styles.buy}
            aria-label={t('buyPack', { pack: name })}
            isLoading={purchase.busyPack === pack.id}
            onClick={onBuy}
          >
            {t('buy')}
          </NativeButton>
        ) : null}
      </Card>
    </li>
  );
}

const HELP_LABELS: Partial<Record<PurchaseProblemKey, 'register' | 'confirmEmail'>> = {
  registrationRequired: 'register',
  emailNotVerified: 'confirmEmail',
};

function Problem({ problem }: { problem: NonNullable<PurchaseState['problem']> }) {
  const t = useTranslations('billing');
  const tCredits = useTranslations('credits');
  const locale = useLocale();
  const label = HELP_LABELS[problem.key];

  return (
    <Notice
      status="warning"
      action={
        problem.path ? (
          <LinkButton size="s" href={problem.path}>
            {label ? tCredits(label) : t('signIn')}
          </LinkButton>
        ) : null
      }
    >
      {t(`problems.${problem.key}`, { time: formatLocalizedDateTime(problem.time ?? '', locale) })}
    </Notice>
  );
}
