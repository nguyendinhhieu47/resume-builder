'use client';

import { useEffect, useRef } from 'react';
import { useTranslations } from 'next-intl';

import { DoodleButton } from '@/components/mascot';
import { addressForms } from '@/lib/mascot/address';
import type { Address } from '@/lib/mascot/memory';
import { useAddress } from '@/lib/mascot/use-address';

import styles from './guide.module.css';

export interface GuideGreetingProps {
  step: 'address' | 'invite';
  onAnswer: (address: Address) => void;
  onStart: () => void;
  onSkip: () => void;
}

export function GuideGreeting({ step, onAnswer, onStart, onSkip }: GuideGreetingProps) {
  const t = useTranslations('workbench.guide.greeting');
  const tAddress = useTranslations('common.mascot.address');
  const address = useAddress();
  const startRef = useRef<HTMLButtonElement>(null);
  const hasAnswered = useRef(false);

  // The button that was pressed is gone.
  useEffect(() => {
    if (step === 'invite' && hasAnswered.current) startRef.current?.focus();
  }, [step]);

  const answer = (choice: Address) => {
    hasAnswered.current = true;
    onAnswer(choice);
  };

  return (
    <>
      <h2 className={styles.title}>{t('hello')}</h2>
      {step === 'address' ? (
        <>
          <p>{t('howToAddress')}</p>
          <div className={styles.buttons}>
            <DoodleButton onClick={() => answer('brother')}>{addressForms(tAddress('brother')).You}</DoodleButton>
            <DoodleButton onClick={() => answer('sister')}>{addressForms(tAddress('sister')).You}</DoodleButton>
            <DoodleButton onClick={() => answer('anyone')}>{t('anyone')}</DoodleButton>
          </div>
        </>
      ) : (
        <>
          <p>{t('invite', address)}</p>
          <div className={styles.buttons}>
            <DoodleButton ref={startRef} tone="go" onClick={onStart}>
              {t('start')}
            </DoodleButton>
            <DoodleButton onClick={onSkip}>{t('skip')}</DoodleButton>
          </div>
        </>
      )}
    </>
  );
}
