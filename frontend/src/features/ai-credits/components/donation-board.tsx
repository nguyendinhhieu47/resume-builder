/**
 * @file donation-board.tsx
 * @description The mascot's board: why nothing can be bought yet, and the owner's account for
 * those who want to help. Free of React Aria, for /pricing.
 */

'use client';

import { useState } from 'react';
import { Check } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';

import { DoodleBox, DoodleButton, Mascot } from '@/components/mascot';
import type { Donation } from '@/contracts/billing.contract';
import { useAddress } from '@/lib/mascot/use-address';

import { useCopy } from '../hooks/use-copy';
import { withoutSpaces } from '../lib/money';
import styles from './donation-board.module.css';
import srOnly from './sr-only.module.css';

export interface DonationBoardProps {
  donation: Donation;
}

export function DonationBoard({ donation }: DonationBoardProps) {
  const t = useTranslations('billing.donate');
  const tOrder = useTranslations('billing.order');
  const locale = useLocale();
  const address = useAddress();
  const { result, copy } = useCopy();
  const [hasQr, setHasQr] = useState(true);
  const { bank, account, holder, qrUrl } = donation;

  return (
    <div className={styles.holder}>
      <Mascot pose="sad" isTalking className={styles.mascot} />
      <DoodleBox tone="board" stroke={5} seed={21} className={styles.board}>
        <div className={styles.content}>
          <div className={styles.words}>
            <h3 className={styles.heading}>{t('heading')}</h3>
            <p>{t('text', address)}</p>
            <DoodleBox tone="paper" stroke={2.6} seed={22} className={styles.account}>
              <div className={styles.what}>
                <p>
                  {bank} · {holder}
                </p>
                <p className={styles.number}>
                  <span className={srOnly.text}>{tOrder('account')} </span>
                  {account}
                </p>
              </div>
              <DoodleButton tone="go" className={styles.copy} onClick={() => void copy(withoutSpaces(account))}>
                {result?.ok ? <Check aria-hidden="true" /> : null}
                {result?.ok ? tOrder('copied') : tOrder('copy')}
                <span className={srOnly.text}> {tOrder('account')}</span>
              </DoodleButton>
            </DoodleBox>
            <p role="status" className={result?.ok === false ? undefined : srOnly.text}>
              {result ? (result.ok ? tOrder('copiedValue', { value: result.value }) : tOrder('copyFailed')) : null}
            </p>
            {locale === 'vi' ? null : <p>{t('abroad')}</p>}
          </div>
          {hasQr ? (
            <DoodleBox tone="paper" stroke={3} seed={23} className={styles.qr}>
              {/* Drawn by another service, which does not get the address of this page. */}
              {/* eslint-disable-next-line @next/next/no-img-element -- from another host, and nothing to resize */}
              <img
                src={qrUrl}
                alt={t('qrAlt', { account, bank })}
                width={180}
                height={180}
                referrerPolicy="no-referrer"
                onError={() => setHasQr(false)}
              />
              <p>{t('scan')}</p>
            </DoodleBox>
          ) : null}
        </div>
      </DoodleBox>
    </div>
  );
}
