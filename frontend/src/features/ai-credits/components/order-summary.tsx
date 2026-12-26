'use client';

import { useId } from 'react';
import { useLocale, useTranslations } from 'next-intl';

import type { Order } from '@/contracts/billing.contract';

import { knownPack } from '../lib/history-text';
import { formatVnd } from '../lib/money';
import styles from './order-rows.module.css';

/** What was ordered, once there is nothing more to pay. */
export function OrderSummary({ order }: { order: Order }) {
  const t = useTranslations('billing.order');
  const tBilling = useTranslations('billing');
  const locale = useLocale();
  const id = useId();
  const known = knownPack(order.pack);
  const amount = tBilling('amount', { count: order.credits });

  return (
    <section className={styles.section} aria-labelledby={id}>
      <h2 id={id} className={styles.heading}>
        {t('codeTitle', { code: order.code })}
      </h2>
      <dl>
        <div className={styles.pair}>
          <dt className={styles.label}>{t('pack')}</dt>
          <dd className={styles.value}>{known ? `${tBilling(`packs.${known}`)} · ${amount}` : amount}</dd>
        </div>
        <div className={styles.pair}>
          <dt className={styles.label}>{t('price')}</dt>
          <dd className={styles.value}>{formatVnd(order.priceVnd, locale)}</dd>
        </div>
      </dl>
    </section>
  );
}
