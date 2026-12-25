'use client';

import type { ReactNode } from 'react';
import { ListChecks, Mail, MessagesSquare, Minimize2, Target } from 'lucide-react';
import { useTranslations } from 'next-intl';

export interface QuickPrompt {
  id: string;
  label: string;
  icon: ReactNode;
  prompt: string;
}

/** Ready-made questions. The built-in rules recognise them by words such as "STAR" and "@design". */
export function useQuickPrompts(): QuickPrompt[] {
  const t = useTranslations('workbench.ai');
  return [
    { id: 'tailor', icon: <Target />, label: t('chipTailorJd'), prompt: t('promptTailorJd') },
    { id: 'bullets', icon: <ListChecks />, label: t('chipXyzBullets'), prompt: t('promptXyzBullets') },
    { id: 'one-page', icon: <Minimize2 />, label: t('chipOnePage'), prompt: t('promptOnePage') },
    { id: 'interview', icon: <MessagesSquare />, label: t('chipMockInterview'), prompt: t('promptMockInterview') },
    { id: 'letter', icon: <Mail />, label: t('chipCoverTracker'), prompt: t('promptCoverTracker') },
  ];
}
