/**
 * @file history-text.ts
 * @description Which words tell one row of the credit history; they are in `billing.history`.
 */

import type { CreditHistoryItem } from '../../../contracts/billing.contract.ts';

/** The packs that have a name in the messages. */
const PACKS = ['small', 'medium', 'large'] as const;
export type KnownPack = (typeof PACKS)[number];

export const knownPack = (id: string | null): KnownPack | null => PACKS.find((pack) => pack === id) ?? null;

export type HistoryTitle =
  | 'useChat' | 'useReview' | 'useLetter' | 'useOther'
  | 'buy' | 'buyOther' | 'refund' | 'refundOther'
  | 'trial' | 'grant' | 'added' | 'removed';

export interface HistoryLine {
  title: HistoryTitle;
  /** For `buy` and `refund`. */
  pack: KnownPack | null;
  /** The request gave no answer and its credit came back: the server tells both in this one row. */
  isReturned: boolean;
}

/** `assist` is also the name of rewriting, but only the cover letter sends it. */
const USES: Record<string, HistoryTitle> = { chat: 'useChat', review: 'useReview', assist: 'useLetter' };

function titleOf({ reason, feature, delta }: CreditHistoryItem, pack: KnownPack | null): HistoryTitle {
  switch (reason) {
    case 'hold':
    case 'return':
      return USES[feature ?? ''] ?? 'useOther';
    case 'purchase':
      return pack ? 'buy' : 'buyOther';
    case 'refund':
      return pack ? 'refund' : 'refundOther';
    case 'trial':
    case 'grant':
      return reason;
    default:
      return delta < 0 ? 'removed' : 'added';
  }
}

export function historyLine(item: CreditHistoryItem): HistoryLine {
  const pack = knownPack(item.pack);
  return { title: titleOf(item, pack), pack, isReturned: item.reason === 'return' };
}
