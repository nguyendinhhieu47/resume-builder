import {
  FileText,
  Gift,
  MessageCircle,
  Minus,
  Plus,
  ScanSearch,
  ShoppingBag,
  Sparkles,
  Undo2,
  type LucideIcon,
} from 'lucide-react';

import type { HistoryTitle } from '../lib/history-text';

const ICONS: Record<HistoryTitle, LucideIcon> = {
  useChat: MessageCircle,
  useReview: ScanSearch,
  useLetter: FileText,
  useOther: Sparkles,
  buy: ShoppingBag,
  buyOther: ShoppingBag,
  refund: Undo2,
  refundOther: Undo2,
  trial: Gift,
  grant: Gift,
  added: Plus,
  removed: Minus,
};

/** The picture of one row of the credit history; its title says the same. */
export function HistoryIcon({ title }: { title: HistoryTitle }) {
  const Icon = ICONS[title];
  return <Icon aria-hidden="true" />;
}
