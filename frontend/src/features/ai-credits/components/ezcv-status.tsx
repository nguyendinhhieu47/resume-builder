'use client';

import { useLocale, useTranslations } from 'next-intl';

import { formatLocalizedDateTime } from '@/i18n/locales';

import type { Credits } from '../hooks/use-credits';
import { aiNote } from '../lib/ai-note';
import { creditsLeft } from '../lib/ezcv-access';

/** One line about EzCV AI in a list of choices: what is left and what goes next, or what is missing. */
export function EzcvStatus({ credits }: { credits: Credits }) {
  const t = useTranslations('credits');
  const locale = useLocale();
  const { overview } = credits;

  const note = aiNote({ provider: 'ezcv', hasKey: false, credits, failure: null });
  if (note) return t(`errors.${note.key}` as never, { time: formatLocalizedDateTime(note.time ?? '', locale) } as never);

  const count = creditsLeft(overview);
  if (!overview || !count) return t('noKeyNeeded');
  const isResting = overview.trialExhausted && overview.free > 0 && overview.resumesAt;
  return [
    t('left', { count }),
    overview.next && t(overview.next === 'free' ? 'nextFree' : 'nextPaid'),
    isResting && t('freeResting', { count: overview.free, time: formatLocalizedDateTime(isResting, locale) }),
  ]
    .filter(Boolean)
    .join(' · ');
}
