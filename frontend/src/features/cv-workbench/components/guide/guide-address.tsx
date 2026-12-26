'use client';

import type { Ref } from 'react';
import { useId } from 'react';
import { useTranslations } from 'next-intl';

import { DoodleButton } from '@/components/mascot';
import { addressForms } from '@/lib/mascot/address';
import type { Address } from '@/lib/mascot/memory';

import styles from './guide.module.css';

export interface GuideAddressProps {
  /** On the first answer. */
  firstRef?: Ref<HTMLButtonElement>;
  onAnswer: (address: Address) => void;
}

/** How to address somebody, and the three answers. */
export function GuideAddress({ firstRef, onAnswer }: GuideAddressProps) {
  const t = useTranslations('workbench.guide.greeting');
  const tAddress = useTranslations('common.mascot.address');
  const id = useId();

  return (
    <>
      <p id={id}>{t('howToAddress')}</p>
      <div role="group" aria-labelledby={id} className={styles.buttons}>
        <DoodleButton ref={firstRef} onClick={() => onAnswer('brother')}>
          {addressForms(tAddress('brother')).You}
        </DoodleButton>
        <DoodleButton onClick={() => onAnswer('sister')}>{addressForms(tAddress('sister')).You}</DoodleButton>
        <DoodleButton onClick={() => onAnswer('anyone')}>{t('anyone')}</DoodleButton>
      </div>
    </>
  );
}
