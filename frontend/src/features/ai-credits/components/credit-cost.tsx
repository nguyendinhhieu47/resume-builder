'use client';

import { useTranslations } from 'next-intl';

import type { AiChoice } from '../hooks/use-ai-choice';
import { usesCredit } from '../lib/ezcv-access';

export interface CreditCostProps {
  choice: Pick<AiChoice, 'settings' | 'credits'>;
  /** For `aria-describedby` of the buttons it is about, where `costsCredit` says yes. */
  id: string;
  className?: string;
  /** Where "each request" does not say enough. */
  children?: string;
}

export const costsCredit = ({ settings, credits }: CreditCostProps['choice']) => usesCredit(settings.provider, credits);

/** What a press costs, beside controls that ask the AI at once. Nothing where it costs no credit. */
export function CreditCost({ choice, id, className, children }: CreditCostProps) {
  const t = useTranslations('credits');
  if (!costsCredit(choice)) return null;
  return (
    <p id={id} className={className}>
      {children ?? t('usesOne')}
    </p>
  );
}
