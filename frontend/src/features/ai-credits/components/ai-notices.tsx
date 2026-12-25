'use client';

import { useRef, useSyncExternalStore } from 'react';
import { CircleAlert, Info } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';

import { LinkButton } from '@/components/link-button';
import { NativeButton } from '@/components/native-button';
import { formatLocalizedDateTime } from '@/i18n/locales';
import { pricingPath, registerPath, verifyEmailPath } from '@/lib/redirect';

import type { AiChoice } from '../hooks/use-ai-choice';
import { useHere } from '../hooks/use-here';
import type { AiFailure } from '../lib/ai-errors';
import { aiNote, type AiNoteAction } from '../lib/ai-note';
import { isDataNoticeSeen, markDataNoticeSeen, subscribeDataNotice } from '../lib/data-notice';
import styles from './ai-notices.module.css';

const LINKS = {
  buy: { path: pricingPath, label: 'buy' },
  register: { path: registerPath, label: 'register' },
  confirm: { path: verifyEmailPath, label: 'confirmEmail' },
} as const satisfies Record<Exclude<AiNoteAction, 'useEzcv'>, { path: (here: string) => string; label: string }>;

/** The way out of what stands between the person and EzCV AI; each leads back here. */
export function CreditLink({ action, variant = 'filled' }: { action: keyof typeof LINKS; variant?: 'tonal' | 'filled' }) {
  const t = useTranslations('credits');
  const here = useHere();
  const { path, label } = LINKS[action];
  return (
    <LinkButton variant={variant} size="s" href={path(here)}>
      {t(label)}
    </LinkButton>
  );
}

export interface AiNoticesProps {
  choice: AiChoice;
  /** Why the last request came to nothing. */
  failure: AiFailure | null;
  /** While a request runs its own credit is set aside; "none left" would read like a refusal of it. */
  isRunning: boolean;
}

/**
 * What there is to know before the next request: why the last one was refused, what stands in the
 * way, or, once per account, where EzCV AI sends the CV. The status line is there before there is
 * anything to say, so that screen readers hear it.
 */
export function AiNotices({ choice, failure, isRunning }: AiNoticesProps) {
  const t = useTranslations('credits');
  const locale = useLocale();
  const box = useRef<HTMLDivElement>(null);
  const { settings, hasKey, credits, change, isUndecided } = choice;
  const isSeen = useSyncExternalStore(subscribeDataNotice, isDataNoticeSeen, () => true);

  const note = isRunning ? null : aiNote({ provider: settings.provider, hasKey, credits, failure });
  const isProblem = failure !== null && note?.key !== 'canSendNow';
  const canUse = credits.access === 'ready' || credits.access === 'unknown';
  const showsData = !note && !isSeen && !isUndecided && settings.provider === 'ezcv' && canUse;

  // The button that is pressed goes away; the focus stays close by.
  const keepFocus = () => box.current?.focus({ preventScroll: true });

  return (
    <div ref={box} role="status" tabIndex={-1} className={styles.region}>
      {note ? (
        <div className={styles.note} data-status={isProblem ? 'warning' : 'info'}>
          {isProblem ? <CircleAlert aria-hidden="true" /> : <Info aria-hidden="true" />}
          <p className={styles.text}>
            {t(`errors.${note.key}` as never, { time: formatLocalizedDateTime(note.time ?? '', locale) } as never)}
            {note.credit ? ` ${t(`outcome.${note.credit}`)}` : null}
          </p>
          {note.action === 'useEzcv' ? (
            <NativeButton
              variant="filled"
              size="s"
              onClick={() => {
                keepFocus();
                change({ provider: 'ezcv' });
              }}
            >
              {t('useEzcv')}
            </NativeButton>
          ) : note.action ? (
            <CreditLink action={note.action} />
          ) : null}
        </div>
      ) : null}
      {showsData ? (
        <div className={styles.note} data-status="info">
          <Info aria-hidden="true" />
          <p className={styles.text}>{t('dataNotice')}</p>
          <NativeButton
            variant="text"
            size="s"
            onClick={() => {
              keepFocus();
              markDataNoticeSeen();
            }}
          >
            {t('dataNoticeClose')}
          </NativeButton>
        </div>
      ) : null}
    </div>
  );
}
