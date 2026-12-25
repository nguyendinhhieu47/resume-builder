'use client';

import { useTranslations } from 'next-intl';

import { Badge } from '@/components/badge';
import type { CreditsOverview } from '@/contracts/billing.contract';

import { creditsLeft } from '../lib/ezcv-access';

/** "Còn 27 lượt". Nothing where there is no number: no credits here, or the balance is not known. */
export function CreditBadge({ overview, className }: { overview: CreditsOverview | null; className?: string }) {
  const t = useTranslations('credits');
  const count = creditsLeft(overview);
  if (count === null) return null;
  return (
    <Badge status={count === 0 ? 'attention' : 'info'} className={className}>
      {count === 0 && overview?.trialPending ? t('notYet') : t('left', { count })}
    </Badge>
  );
}
