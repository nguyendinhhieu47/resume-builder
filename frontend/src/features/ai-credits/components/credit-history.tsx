'use client';

import { useEffect, useRef } from 'react';
import { useLocale, useTranslations } from 'next-intl';

import { NativeButton } from '@/components/native-button';
import { DelayedSkeletonContainer, Skeleton } from '@/components/skeleton';
import type { CreditHistoryItem } from '@/contracts/billing.contract';
import { LOCALE_META, formatLocalizedDateTime, normalizeLocale } from '@/i18n/locales';
import { cx } from '@/lib/cx';

import { useCreditHistory } from '../hooks/use-credit-history';
import type { Credits } from '../hooks/use-credits';
import { historyLine } from '../lib/history-text';
import styles from './credit-history.module.css';
import sectionStyles from './credits-view.module.css';
import { HistoryIcon } from './history-icon';
import { Notice } from './notice';
import srOnly from './sr-only.module.css';

/** What was bought, given and used, newest first. */
export function CreditHistory({ credits }: { credits: Credits }) {
  const t = useTranslations('billing.history');
  const tGeneral = useTranslations('common.general');
  const { status, items, hasMore, isLoadingMore, hasFailed, refresh, more } = useCreditHistory(credits);
  const listRef = useRef<HTMLUListElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  /** The first new row takes the focus when "Show more" goes away under it. */
  const focusAt = useRef<number | null>(null);

  const showMore = async () => {
    focusAt.current = document.activeElement === buttonRef.current ? items.length : null;
    await more();
  };

  useEffect(() => {
    if (focusAt.current === null || isLoadingMore) return;
    const row = listRef.current?.children[focusAt.current] as HTMLElement | undefined;
    if (row && !hasMore) row.focus({ preventScroll: true });
    if (row) focusAt.current = null;
  }, [items, hasMore, isLoadingMore]);

  return (
    <section className={sectionStyles.section} aria-labelledby="credits-history">
      <h2 id="credits-history" className={sectionStyles.heading}>
        {t('title')}
      </h2>
      <div role="alert">
        {status === 'failed' ? (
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
      {status === 'loading' ? (
        <DelayedSkeletonContainer className={styles.bones} ariaLabel={t('loading')}>
          {[0, 1, 2].map((index) => (
            <Skeleton key={index} height={56} radius={12} />
          ))}
        </DelayedSkeletonContainer>
      ) : null}
      {status === 'ready' && items.length === 0 ? <p>{t('empty')}</p> : null}
      {items.length > 0 ? (
        <ul ref={listRef} className={styles.list}>
          {items.map((item) => (
            <HistoryRow key={item.id} item={item} />
          ))}
        </ul>
      ) : null}
      <p role="status" className={srOnly.text}>
        {items.length > 0 ? t('shown', { count: items.length }) : null}
      </p>
      <div role="alert">{hasFailed ? <Notice status="warning">{t('moreFailed')}</Notice> : null}</div>
      {hasMore ? (
        <NativeButton
          ref={buttonRef}
          variant="tonal"
          className={styles.more}
          isLoading={isLoadingMore}
          onClick={() => void showMore()}
        >
          {t('more')}
        </NativeButton>
      ) : null}
    </section>
  );
}

function HistoryRow({ item }: { item: CreditHistoryItem }) {
  const t = useTranslations('billing.history');
  const tPacks = useTranslations('billing.packs');
  const locale = useLocale();
  const { title, pack, isReturned } = historyLine(item);
  const change = new Intl.NumberFormat(LOCALE_META[normalizeLocale(locale)].intlTag, {
    signDisplay: 'exceptZero',
  }).format(item.delta);

  return (
    <li className={styles.row} tabIndex={-1}>
      <span className={styles.icon} data-status={item.delta > 0 && !isReturned ? 'success' : undefined}>
        <HistoryIcon title={title} />
      </span>
      <div className={styles.what}>
        <p className={styles.title}>{t(title, { pack: pack ? tPacks(pack) : '' })}</p>
        <p className={styles.detail}>
          <time dateTime={item.createdAt}>{formatLocalizedDateTime(item.createdAt, locale)}</time>
          {' · '}
          {isReturned ? t('returned') : t(item.kind === 'free' ? 'isFree' : 'isPaid')}
          {item.orderCode ? ` · ${t('orderCode', { code: item.orderCode })}` : null}
        </p>
      </div>
      <p className={cx(styles.change, item.delta > 0 && styles.gain, isReturned && styles.none)}>
        {t('change', { count: Math.abs(item.delta), change })}
      </p>
    </li>
  );
}
