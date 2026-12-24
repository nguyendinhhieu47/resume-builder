'use client';

import { useTranslations } from 'next-intl';
import type { AgentToken } from '@/contracts/agent.contract';

/**
 * How a key is named on screen. The client that used it leads, the name it was given follows.
 * A pairing's stored name is a fixed English label, so it is said in the reader's language.
 */
export function useKeyName(token: AgentToken) {
  const t = useTranslations('workspace.integrations');
  const given = token.kind === 'pair' ? t('pairingName') : token.name;
  const title = token.clientName || given;
  const alias = title === given ? null : given;
  return { title, alias, full: alias ? `${title} (${alias})` : title };
}
