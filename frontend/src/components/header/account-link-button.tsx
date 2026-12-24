'use client';

import { useTranslations } from 'next-intl';

import { LinkButton, type LinkButtonProps } from '../link-button';
import type { AccountLink } from './site-nav';

export interface AccountLinkButtonProps extends Omit<LinkButtonProps, 'href' | 'children'> {
  account: AccountLink;
}

/** Sign in, save the guest's work to an account, or go to the documents. */
export function AccountLinkButton({ account, ...props }: AccountLinkButtonProps) {
  const t = useTranslations('common.nav');
  const label = {
    'signed-out': t('login'),
    guest: `${t('guestBadge')} · ${t('saveAccount')}`,
    'signed-in': t('dashboard'),
  }[account.kind];

  return (
    <LinkButton {...props} href={account.href}>
      {label}
    </LinkButton>
  );
}
