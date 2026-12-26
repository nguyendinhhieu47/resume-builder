'use client';

import { useState } from 'react';
import { ExternalLink } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';

import { LinkButton } from '@/components/link-button';
import type { Order } from '@/contracts/billing.contract';

import { knownPack } from '../lib/history-text';
import { formatVnd } from '../lib/money';
import { Notice } from './notice';
import styles from './payment-qr.module.css';

export interface PaymentQrProps {
  order: Order;
  bank: NonNullable<Order['bank']>;
}

/** What is being bought, and the transfer as a picture to scan. */
export function PaymentQr({ order, bank }: PaymentQrProps) {
  const t = useTranslations('billing.order');
  const tBilling = useTranslations('billing');
  const locale = useLocale();
  const known = knownPack(order.pack);
  const price = formatVnd(order.priceVnd, locale);

  return (
    <div className={styles.payment}>
      <div className={styles.summary}>
        <div>
          {known ? <p className={styles.pack}>{tBilling(`packs.${known}`)}</p> : null}
          <p>{tBilling('amount', { count: order.credits })}</p>
        </div>
        <p className={styles.price}>{price}</p>
      </div>
      <QrImage url={bank.qrUrl} alt={t('qrAlt', { amount: price, account: bank.account, code: order.code })} />
    </div>
  );
}

/** Drawn by another service, which gets the transfer to draw but not the address of this page. */
function QrImage({ url, alt }: { url: string; alt: string }) {
  const t = useTranslations('billing.order');
  const [hasFailed, setFailed] = useState(false);

  return (
    <>
      <div role="status" className={styles.failed}>
        {hasFailed ? <Notice status="warning">{t('qrFailed')}</Notice> : null}
      </div>
      {hasFailed ? null : (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element -- from another host, and nothing to resize */}
          <img
            src={url}
            alt={alt}
            width={300}
            height={300}
            referrerPolicy="no-referrer"
            className={styles.image}
            onError={() => setFailed(true)}
          />
          <div className={styles.scan}>
            <p className={styles.scanTitle}>{t('scan')}</p>
            <p>{t('scanText')}</p>
          </div>
          <p className={styles.hint}>{t('openQrHint')}</p>
          {/* Not a download: browsers ignore that for another host. An opened picture can be saved. */}
          <LinkButton
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            referrerPolicy="no-referrer"
            prefetch={false}
            icon={<ExternalLink />}
          >
            {t('openQr')}
          </LinkButton>
        </>
      )}
    </>
  );
}
