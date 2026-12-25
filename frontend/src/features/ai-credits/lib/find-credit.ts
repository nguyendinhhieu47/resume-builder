import { CreditHistorySchema } from '@/contracts/billing.contract';
import { apiClient } from '@/lib/api-client';

import { checkCredit } from './credit-check';

/** What the server wrote down about the credit of a chat answer that ended early. */
export const findChatCredit = (openedAt: Date | null, hasContent: boolean) =>
  checkCredit({
    feature: 'chat',
    openedAt,
    hasContent,
    fetchHistory: async () =>
      (await apiClient('/billing/history', { schema: CreditHistorySchema, cache: 'no-store' })).items,
  });
