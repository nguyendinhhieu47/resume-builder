'use client';

import { useId } from 'react';
import { Check, Copy } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';

import { NativeButton } from '@/components/native-button';
import type { Order } from '@/contracts/billing.contract';
import { cx } from '@/lib/cx';

import { useCopy } from '../hooks/use-copy';
import { copyableAmount, formatVnd, withoutSpaces } from '../lib/money';
import styles from './order-rows.module.css';
import srOnly from './sr-only.module.css';

export interface TransferDetailsProps {
  order: Order;
  bank: NonNullable<Order['bank']>;
}

/** The transfer as text to copy. What it has to say comes first: without it no credits are added. */
export function TransferDetails({ order, bank }: TransferDetailsProps) {
  const t = useTranslations('billing.order');
  const locale = useLocale();
  const { result, copy } = useCopy();
  const id = useId();

  const rows = [
    { key: 'content', label: t('content'), value: order.code, copies: withoutSpaces(order.code) },
    { key: 'price', label: t('price'), value: formatVnd(order.priceVnd, locale), copies: copyableAmount(order.priceVnd) },
    { key: 'account', label: t('account'), value: bank.account, copies: withoutSpaces(bank.account) },
    { key: 'bank', label: `${t('bank')} · ${t('holder')}`, value: `${bank.name} · ${bank.holder}`, copies: null },
  ];

  return (
    <section className={styles.section} aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`} className={styles.heading}>
        {t('transfer')}
      </h2>
      <ul>
        {rows.map((row) => {
          const isCopied = row.copies !== null && result?.ok === true && result.value === row.copies;
          const isContent = row.key === 'content';
          return (
            <li key={row.key} className={cx(styles.row, isContent && styles.important)}>
              <div className={styles.what}>
                <p id={`${id}-${row.key}`} className={styles.label}>
                  {row.label}
                </p>
                <p className={styles.value}>{row.value}</p>
              </div>
              {row.copies === null ? null : (
                <NativeButton
                  variant={isContent ? 'filled' : 'tonal'}
                  icon={isCopied ? <Check /> : <Copy />}
                  // What it says at the moment, "Copy" or "Copied", and of which row.
                  id={`${id}-${row.key}-copy`}
                  aria-labelledby={`${id}-${row.key}-copy ${id}-${row.key}`}
                  onClick={() => void copy(row.copies as string)}
                >
                  {isCopied ? t('copied') : t('copy')}
                </NativeButton>
              )}
            </li>
          );
        })}
      </ul>
      <p role="status" className={result?.ok === false ? styles.copyFailed : srOnly.text}>
        {result ? (result.ok ? t('copiedValue', { value: result.value }) : t('copyFailed')) : null}
      </p>
      <p className={styles.keep}>{t('keepContent')}</p>
    </section>
  );
}
