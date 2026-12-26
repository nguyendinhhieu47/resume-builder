'use client';

import { useTranslations } from 'next-intl';

import { addressForms, type AddressForms } from './address';
import { useMascotMemory } from './use-mascot-memory';

/** `{you}` and `{You}` of the mascot's texts, as this person wants to be called. */
export function useAddress(): AddressForms {
  const t = useTranslations('common.mascot.address');
  const { address } = useMascotMemory();
  return addressForms(t(address ?? 'anyone'));
}
