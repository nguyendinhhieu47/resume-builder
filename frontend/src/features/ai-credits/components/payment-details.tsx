'use client';

import { useId, useState } from 'react';
import { Check, Copy, ExternalLink } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';

import { LinkButton } from '@/components/link-button';
import { NativeButton } from '@/components/native-button';
import type { Order } from '@/contracts/billing.contract';

import { useCopy } from '../hooks/use-copy';
import { copyableAmount, formatVnd, withoutSpaces } from '../lib/money';
import { Notice } from './notice';
import styles from './payment-details.module.css';
import srOnly from './sr-only.module.css';

export interface PaymentDetailsProps {
  order: Order;
  bank: NonNullable<Order['bank']>;
}

/** The transfer as a picture to scan and as text to copy. */
export function PaymentDetails({ order, bank }: PaymentDetailsProps) {
  const t = useTranslations('billing.order');
  const locale = useLocale();
  const { result, copy } = useCopy();
  const id = useId();
  const price = formatVnd(order.priceVnd, locale);

  const rows = [
    { label: 'bank', value: bank.name, copies: null },
    { label: 'holder', value: bank.holder, copies: null },
    { label: 'account', value: bank.account, copies: withoutSpaces(bank.account) },
    { label: 'price', value: price, copies: copyableAmount(order.priceVnd) },
    { label: 'content', value: order.code, copies: withoutSpaces(order.code) },
  ] as const;

  return (
    <div className={styles.payment}>
      <QrImage url={bank.qrUrl} alt={t('qrAlt', { amount: price, account: bank.account, code: order.code })} />
      <div className={styles.details}>
        <dl className={styles.rows}>
          {rows.map((row) => {
            const isCopied = row.copies !== null && result?.ok === true && result.value === row.copies;
            return (
              <div key={row.label} className={styles.row}>
                <div className={styles.what}>
                  <dt id={`${id}-${row.label}`}>{t(row.label)}</dt>
                  <dd>{row.value}</dd>
                </div>
                {row.copies === null ? null : (
                  <NativeButton
                    variant="tonal"
                    size="s"
                    icon={isCopied ? <Check /> : <Copy />}
                    // What it says at the moment, "Copy" or "Copied", and of which row.
                    id={`${id}-${row.label}-copy`}
                    aria-labelledby={`${id}-${row.label}-copy ${id}-${row.label}`}
                    onClick={() => void copy(row.copies)}
                  >
                    {isCopied ? t('copied') : t('copy')}
                  </NativeButton>
                )}
              </div>
            );
          })}
        </dl>
        <p role="status" className={result?.ok === false ? styles.copyFailed : srOnly.text}>
          {result ? (result.ok ? t('copiedValue', { value: result.value }) : t('copyFailed')) : null}
        </p>
        <p className={styles.keep}>{t('keepContent')}</p>
      </div>
    </div>
  );
}

/** Drawn by another service, which gets the transfer to draw but not the address of this page. */
function QrImage({ url, alt }: { url: string; alt: string }) {
  const t = useTranslations('billing.order');
  const [hasFailed, setFailed] = useState(false);

  return (
    <div className={styles.qr}>
      <div role="status" className={styles.qrFailed}>
        {hasFailed ? <Notice status="warning">{t('qrFailed')}</Notice> : null}
      </div>
      {hasFailed ? null : (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element -- from another host, and nothing to resize */}
          <img
            src={url}
            alt={alt}
            width={220}
            height={220}
            referrerPolicy="no-referrer"
            className={styles.image}
            onError={() => setFailed(true)}
          />
          <p className={styles.scan}>{t('scan')}</p>
          {/* Not a download: browsers ignore that for another host. An opened picture can be saved. */}
          <LinkButton
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            referrerPolicy="no-referrer"
            prefetch={false}
            variant="outlined"
            size="s"
            icon={<ExternalLink />}
          >
            {t('openQr')}
          </LinkButton>
          <p className={styles.hint}>{t('openQrHint')}</p>
        </>
      )}
    </div>
  );
}
