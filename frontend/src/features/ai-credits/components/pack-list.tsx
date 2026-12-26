/**
 * @file pack-list.tsx
 * @description The packs with their prices, and the way to buy one. Free of React Aria, for /pricing.
 */

'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';

import { Badge } from '@/components/badge';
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
import { bestValue, chosenPack } from '../lib/pack-choice';
import type { PurchaseProblemKey } from '../lib/purchase';
import { donationToShow, shopMode } from '../lib/shop';
import { returnPath, type ShopPage } from '../lib/shop-paths';
import { LazyDonationBoard } from './lazy-donation-board';
import { Notice } from './notice';
import styles from './pack-list.module.css';
import srOnly from './sr-only.module.css';

export interface PackListProps {
  /** The page it is on, which a person comes back to after signing up. */
  page: ShopPage;
}

export function PackList({ page }: PackListProps) {
  const { shop } = useShop();
  const purchase = usePurchase();
  const { problem } = purchase;
  const problemRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!problem) return;
    // The button that was pressed can go away with the focus: with the problem, or with the packs
    // that are read again because of it.
    if (document.activeElement === document.body) problemRef.current?.focus({ preventScroll: true });
    problemRef.current?.scrollIntoView({ block: 'nearest' });
  }, [problem, shop]);

  return (
    <div className={styles.shop}>
      <Packs page={page} purchase={purchase} />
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

function Packs({ page, purchase }: PackListProps & { purchase: PurchaseState }) {
  const t = useTranslations('billing.shop');
  const tGeneral = useTranslations('common.general');
  const locale = useLocale();
  const { status, shop } = useShop();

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
              <Skeleton key={index} height={80} radius={20} />
            ))}
          </DelayedSkeletonContainer>
        ) : null}
      </>
    );
  }

  const mode = shopMode(shop);
  const donation = donationToShow(shop);
  if (mode === 'off' && donation) return <LazyDonationBoard donation={donation} />;
  if (mode === 'off' || mode === 'unlimited') return <Notice>{t(mode)}</Notice>;
  if (mode === 'open') return <PackChoice page={page} packs={shop.packs} purchase={purchase} />;

  const best = bestValue(shop.packs);
  return (
    <>
      {donation ? (
        <LazyDonationBoard donation={donation} />
      ) : (
        <Notice className={styles.closed}>
          {mode === 'soon' ? t('soonText') : t('paused', { time: formatLocalizedDateTime(shop.resumesAt ?? '', locale) })}
        </Notice>
      )}
      <ul className={styles.packs}>
        {shop.packs.map((pack) => (
          <li key={pack.id} className={styles.pack}>
            <PackText pack={pack} isBest={pack.id === best} />
          </li>
        ))}
      </ul>
    </>
  );
}

/** The packs to choose from, and one button that says what it buys. */
function PackChoice({ page, packs, purchase }: PackListProps & { packs: Pack[]; purchase: PurchaseState }) {
  const t = useTranslations('billing.shop');
  const tBilling = useTranslations('billing');
  const locale = useLocale();
  const name = useId();
  const listRef = useRef<HTMLFieldSetElement>(null);
  const search = useSearchParams();
  const [picked, setPicked] = useState<string | null>(null);

  // Chosen before signing up or confirming the email address.
  const fromAddress = search.get('pack');
  const { busyPack } = purchase;
  const chosen = chosenPack(packs, [busyPack, picked, fromAddress]);
  const best = bestValue(packs);

  useEffect(() => {
    // The packs come after the page, so the browser could not scroll to them.
    if (fromAddress) listRef.current?.scrollIntoView({ block: 'center' });
  }, [fromAddress]);

  if (!chosen) return null;
  return (
    <>
      <fieldset ref={listRef} className={styles.packs}>
        <legend className={srOnly.text}>{t('choose')}</legend>
        {packs.map((pack) => (
          <label key={pack.id} className={cx(styles.pack, styles.option)}>
            <input
              type="radio"
              name={name}
              value={pack.id}
              className={styles.radio}
              checked={pack.id === chosen.id}
              onChange={() => setPicked(pack.id)}
            />
            <PackText pack={pack} isBest={pack.id === best} />
          </label>
        ))}
      </fieldset>
      <div className={styles.buying}>
        <NativeButton
          size="l"
          className={styles.buy}
          isLoading={busyPack !== null}
          onClick={() => purchase.buy(chosen.id, { page, from: returnPath(search.get('from')) })}
        >
          {t('buyFor', {
            amount: tBilling('amount', { count: chosen.credits }),
            price: formatVnd(chosen.priceVnd, locale),
          })}
        </NativeButton>
        <p className={styles.terms}>
          {page === '/pricing' ? t('needsAccount') : null} {t('terms')}
        </p>
      </div>
    </>
  );
}

function PackText({ pack, isBest }: { pack: Pack; isBest: boolean }) {
  const t = useTranslations('billing.shop');
  const tBilling = useTranslations('billing');
  const locale = useLocale();
  const known = knownPack(pack.id);

  return (
    <span className={styles.text}>
      <span className={styles.what}>
        <span className={styles.credits}>{tBilling('amount', { count: pack.credits })}</span>
        {known ? <span className={styles.name}>{tBilling(`packs.${known}`)}</span> : null}
        {isBest ? (
          <Badge status="success" className={styles.best}>
            {t('bestValue')}
          </Badge>
        ) : null}
      </span>
      <span className={styles.cost}>
        <span className={styles.price}>{formatVnd(pack.priceVnd, locale)}</span>
        <span className={styles.per}>{t('perCredit', { price: formatVnd(pack.priceVnd / pack.credits, locale) })}</span>
      </span>
    </span>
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
