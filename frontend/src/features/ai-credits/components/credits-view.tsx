/**
 * @file credits-view.tsx
 * @description A person's AI credits: what is left, buying more, and what happened to them.
 */

'use client';

import { useLocale, useTranslations } from 'next-intl';

import { Card } from '@/components/card';
import { LinkButton } from '@/components/link-button';
import { NativeButton } from '@/components/native-button';
import { PageHeader } from '@/components/page-header';
import { DelayedSkeletonContainer, Skeleton } from '@/components/skeleton';
import { formatLocalizedDateTime } from '@/i18n/locales';
import { useAccount } from '@/lib/auth/use-account';
import { loginPath } from '@/lib/redirect';

import { useCredits, type Credits } from '../hooks/use-credits';
import { useShop } from '../hooks/use-shop';
import { balanceNotes } from '../lib/ai-note';
import { creditsLeft } from '../lib/ezcv-access';
import { FREE_CREDITS } from '../lib/free-credits';
import { donationToShow } from '../lib/shop';
import { CREDITS_PATH } from '../lib/shop-paths';
import { CreditLink } from './ai-notices';
import { CreditHistory } from './credit-history';
import styles from './credits-view.module.css';
import { LazyDonationBoard } from './lazy-donation-board';
import { Notice } from './notice';
import { PackList } from './pack-list';

export function CreditsView() {
  const t = useTranslations('billing');
  const tCredits = useTranslations('credits');
  const { status } = useAccount({ isCachedEnough: true });
  const credits = useCredits();
  const { overview } = credits;

  if (status === 'signed-out') {
    return (
      <div className={styles.page}>
        <PageHeader title={t('credits.title')} />
        <div role="alert" className={styles.narrow}>
          <Notice
            action={
              <LinkButton size="s" href={loginPath(CREDITS_PATH)}>
                {t('signIn')}
              </LinkButton>
            }
          >
            {t('credits.signedOut')}
          </Notice>
        </div>
      </div>
    );
  }

  // Neither a number nor a history where nothing is counted.
  const isUnlimited = overview?.configured === true && overview.unlimited;

  return (
    <div className={styles.page}>
      <PageHeader title={t('credits.title')} />
      {isUnlimited ? (
        <div className={styles.narrow}>
          <Notice>{t('shop.unlimited')}</Notice>
        </div>
      ) : (
        <div className={styles.columns}>
          <div className={styles.column}>
            <Balance credits={credits} />
            {overview?.configured === false ? (
              <DonationCard />
            ) : (
              <Card className={styles.card}>
                <section className={styles.section} aria-labelledby="credits-buy">
                  <h2 id="credits-buy" className={styles.heading}>
                    {tCredits('buy')}
                  </h2>
                  <PackList page={CREDITS_PATH} />
                </section>
              </Card>
            )}
          </div>
          <Card className={styles.card}>
            <CreditHistory credits={credits} />
          </Card>
        </div>
      )}
    </div>
  );
}

/** Where there is nothing to buy at all. */
function DonationCard() {
  const t = useTranslations('billing.donate');
  const { shop } = useShop();
  const donation = shop && donationToShow(shop);
  if (!donation) return null;

  return (
    <Card className={styles.card}>
      <section className={styles.section} aria-labelledby="credits-donate">
        <h2 id="credits-donate" className={styles.heading}>
          {t('cardTitle')}
        </h2>
        <LazyDonationBoard donation={donation} />
      </section>
    </Card>
  );
}

function Balance({ credits }: { credits: Credits }) {
  const t = useTranslations('billing.credits');
  const tBilling = useTranslations('billing');
  const tCredits = useTranslations('credits');
  const tGeneral = useTranslations('common.general');
  const locale = useLocale();
  const { status, overview, access, refresh } = credits;

  if (!overview) {
    return (
      <div>
        <div role="alert">
          {status === 'unavailable' ? (
            <Notice
              status="warning"
              action={
                <NativeButton size="s" onClick={() => void refresh()}>
                  {tGeneral('retry')}
                </NativeButton>
              }
            >
              {t('failed')}
            </Notice>
          ) : null}
        </div>
        {status === 'unavailable' ? null : (
          <DelayedSkeletonContainer ariaLabel={t('loading')}>
            <Skeleton height={220} radius={28} />
          </DelayedSkeletonContainer>
        )}
      </div>
    );
  }

  const { configured, free, paid, next } = overview;
  if (!configured) {
    return (
      <div>
        <Notice>
          {t('off')} {free + paid > 0 ? tCredits('outcome.kept') : null}
        </Notice>
      </div>
    );
  }
  if (access === 'unconfirmed') {
    return (
      <div>
        <Notice action={<CreditLink action="confirm" />}>{t('confirm', { count: FREE_CREDITS })}</Notice>
      </div>
    );
  }

  const count = creditsLeft(overview) ?? 0;
  const { note, resting } = balanceNotes(credits);

  return (
    <Card className={styles.balance}>
      <section aria-labelledby="credits-left">
        <h2 id="credits-left" className={styles.label}>
          {t('balance')}
        </h2>
        <p className={styles.count}>{tBilling('amount', { count })}</p>
        <div className={styles.kinds} data-status="success">
          {free + paid > 0 ? (
            <div className={styles.bar} aria-hidden="true">
              {free > 0 ? <span className={styles.free} style={{ flexGrow: free }} /> : null}
              {paid > 0 ? <span className={styles.paid} style={{ flexGrow: paid }} /> : null}
            </div>
          ) : null}
          <p>
            <span className={styles.free} aria-hidden="true" />
            {t('free', { count: free })}
          </p>
          <p>
            <span className={styles.paid} aria-hidden="true" />
            {t('paid', { count: paid })}
          </p>
        </div>
        {note ? (
          <p>{tCredits(`errors.${note.key}` as never, { time: formatLocalizedDateTime(note.time ?? '', locale) } as never)}</p>
        ) : next ? (
          <p>{tCredits(next === 'free' ? 'nextFree' : 'nextPaid')}</p>
        ) : null}
        {overview.trialPending && note?.key !== 'freeTomorrow' ? <p>{tCredits('errors.freeTomorrow')}</p> : null}
        {resting > 0 ? <p>{tCredits('freeResting', { count: resting })}</p> : null}
      </section>
    </Card>
  );
}
