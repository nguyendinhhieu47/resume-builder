/**
 * @file order-state.tsx
 * @description What has happened to an order, and what its buyer can do about it.
 */

'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowLeft, Check, CircleAlert, CircleCheck, Clock, LoaderCircle, Mail } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';

import { LinkButton } from '@/components/link-button';
import { NativeButton } from '@/components/native-button';
import { Shape } from '@/components/shape';
import type { Order } from '@/contracts/billing.contract';
import { formatLocalizedDate } from '@/i18n/locales';
import { cx } from '@/lib/cx';
import type { StatusRole } from '@/lib/status-role';

import { useCredits } from '../hooks/use-credits';
import { creditsLeft } from '../lib/ezcv-access';
import { formatVnd } from '../lib/money';
import type { OrderSnapshot } from '../lib/order-watch';
import { clock, isFinal, secondsLeft, type OrderKind, type OrderView } from '../lib/order-view';
import { CREDITS_PATH, backLabel, shopPath } from '../lib/shop-paths';
import styles from './order-state.module.css';
import srOnly from './sr-only.module.css';
import { SupportLine } from './support-line';

const TONES: Record<OrderKind, StatusRole> = {
  waiting: 'info',
  expired: 'neutral',
  old: 'neutral',
  short: 'warning',
  shortUnclear: 'warning',
  paid: 'success',
  paidElsewhere: 'neutral',
  refunded: 'neutral',
};

/** Whether the state itself names the address for help. */
export const isSupportSaid = ({ kind, excessVnd }: OrderView): boolean =>
  !['waiting', 'expired', 'paid', 'refunded'].includes(kind) || excessVnd > 0;

export interface OrderStateProps {
  order: Order;
  view: OrderView;
  state: Omit<OrderSnapshot, 'order'>;
  check: () => Promise<void>;
  from: string | null;
  className?: string;
}

export function OrderState({ order, view, state, check, from, className }: OrderStateProps) {
  const t = useTranslations('billing.order');
  const locale = useLocale();
  const { kind, credits, excessVnd } = view;
  const titleRef = useRef<HTMLHeadingElement>(null);
  const shownKind = useRef(kind);

  useEffect(() => {
    if (shownKind.current === kind) return;
    shownKind.current = kind;
    // What had the focus went away with the payment details.
    if (document.activeElement === document.body) titleRef.current?.focus({ preventScroll: true });
  }, [kind]);

  const support = <SupportLine email={order.supportEmail} code={order.code} />;
  const title = {
    waiting: t('waiting'),
    expired: t('expired'),
    old: t('old'),
    short: t('short'),
    shortUnclear: t('shortUnclear'),
    paid: t('paid', { count: credits }),
    paidElsewhere: t('paidElsewhere'),
    refunded: t('refunded'),
  }[kind];

  const text: Record<OrderKind, ReactNode> = {
    waiting: t('waitingText'),
    expired: t('expiredText'),
    old: (
      <>
        {t('oldText')} {support}
      </>
    ),
    short: (
      <>
        {t('shortText')} {support}
      </>
    ),
    shortUnclear: (
      <>
        {t('shortUnclearText', { received: formatVnd(order.receivedVnd, locale) })} {support}
      </>
    ),
    paid: excessVnd > 0 ? (
      <>
        {t('excess', { amount: formatVnd(excessVnd, locale) })} {support}
      </>
    ) : null,
    paidElsewhere: (
      <>
        {t('paidElsewhereText')} {support}
      </>
    ),
    refunded: null,
  };

  return (
    <div className={cx(styles.state, className)} data-status={TONES[kind]} data-kind={kind}>
      <StateIcon kind={kind} />
      <div className={styles.text}>
        {/* There from the start, so that the arrival of the money is read out. */}
        <div role="status">
          <h2 ref={titleRef} tabIndex={-1} className={styles.title}>
            {title}
          </h2>
        </div>
        {kind === 'paid' ? <Balance /> : null}
        {kind === 'short' ? <Received order={order} /> : null}
        {text[kind] ? <p>{text[kind]}</p> : null}
        {order.refundedVnd > 0 ? <p>{t('refundedText', { amount: formatVnd(order.refundedVnd, locale) })}</p> : null}
        <Ways kind={kind} order={order} from={from} isBehind={state.isBehind} check={check} />
      </div>
      {kind === 'waiting' ? <TimeLeft expiresAt={order.expiresAt} clockOffsetMs={state.clockOffsetMs} /> : null}
    </div>
  );
}

function StateIcon({ kind }: { kind: OrderKind }) {
  if (kind === 'paid') {
    return (
      <Shape name="flower" size={128} className={styles.done}>
        <Check aria-hidden="true" />
      </Shape>
    );
  }
  if (kind === 'waiting') return <LoaderCircle className={styles.spinner} aria-hidden="true" />;
  if (isFinal(kind)) return <CircleCheck aria-hidden="true" />;
  return kind === 'short' || kind === 'shortUnclear' ? <CircleAlert aria-hidden="true" /> : <Clock aria-hidden="true" />;
}

/** How much of the price has come. */
function Received({ order }: { order: Order }) {
  const t = useTranslations('billing.order');
  const locale = useLocale();
  const bold = (chunks: ReactNode) => <b>{chunks}</b>;

  return (
    <div className={styles.received}>
      <div className={styles.bar} aria-hidden="true">
        <span style={{ flexGrow: order.receivedVnd }} />
        <span className={styles.missing} style={{ flexGrow: order.missingVnd }} />
      </div>
      <p>{t.rich('received', { amount: formatVnd(order.receivedVnd, locale), b: bold })}</p>
      <p>{t.rich('missing', { amount: formatVnd(order.missingVnd, locale), b: bold })}</p>
    </div>
  );
}

/** Counts down for the eye. A screen reader gets the time it ends instead, once. */
function TimeLeft({ expiresAt, clockOffsetMs }: { expiresAt: string; clockOffsetMs: number }) {
  const t = useTranslations('billing.order');
  const locale = useLocale();
  const [now, setNow] = useState(Date.now);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  return (
    <p className={styles.timeLeft}>
      <span aria-hidden="true">{t('timeLeft', { time: clock(secondsLeft(expiresAt, now + clockOffsetMs)) })}</span>
      <span className={srOnly.text}>
        {t('waitsUntil', { time: formatLocalizedDate(expiresAt, locale, { timeStyle: 'short' }) })}
      </span>
    </p>
  );
}

/** What there is now, once it has been read after the payment. */
function Balance() {
  const t = useTranslations('billing.order');
  const { status, overview, refresh } = useCredits();
  const [isRead, setRead] = useState(false);

  useEffect(() => {
    let isHere = true;
    void refresh().then(() => isHere && setRead(true));
    return () => {
      isHere = false;
    };
  }, [refresh]);

  const count = creditsLeft(overview);
  if (!isRead || status !== 'ready' || count === null) return null;
  return <p>{t('paidText', { count })}</p>;
}

interface WaysProps {
  kind: OrderKind;
  order: Order;
  from: string | null;
  isBehind: boolean;
  check: () => Promise<void>;
}

/** Whether what is shown is up to date, and what to do next. A paid order offers no further payment. */
function Ways({ kind, order, from, isBehind, check }: WaysProps) {
  const t = useTranslations('billing.order');
  const [isPressed, setPressed] = useState(false);
  const [checkedKind, setCheckedKind] = useState<OrderKind | null>(null);
  const isWaiting = kind === 'waiting';
  const isDone = isFinal(kind);
  const isShort = kind === 'short' || kind === 'shortUnclear';
  const target = from ?? CREDITS_PATH;
  const label = backLabel(target);

  const press = async () => {
    setPressed(true);
    setCheckedKind(null);
    await check();
    setPressed(false);
    setCheckedKind(kind);
  };

  const note = isDone || isPressed
    ? null
    : isBehind
      ? t(isWaiting ? 'behind' : 'checkFailed')
      : checkedKind === kind && !isWaiting
        ? t('nothingNew')
        : null;

  return (
    <div className={styles.ways}>
      {isDone ? (
        <LinkButton href={target} size="l" icon={from ? <ArrowLeft /> : undefined}>
          {t(label)}
        </LinkButton>
      ) : null}
      {isDone && label !== 'backToCredits' ? (
        <LinkButton href={CREDITS_PATH} size="l" variant="tonal">
          {t('backToCredits')}
        </LinkButton>
      ) : null}
      {isShort && order.supportEmail ? (
        <LinkButton href={`mailto:${order.supportEmail}?subject=${encodeURIComponent(order.code)}`} icon={<Mail />}>
          {t('write')}
        </LinkButton>
      ) : null}
      {kind === 'expired' || kind === 'old' ? (
        <LinkButton href={shopPath('/pricing', { pack: order.pack, from })}>{t('newOrder')}</LinkButton>
      ) : null}
      {isWaiting || isDone ? null : (
        <NativeButton variant="outlined" className={styles.onState} isLoading={isPressed} onClick={() => void press()}>
          {t('check')}
        </NativeButton>
      )}
      <p role="status">{note}</p>
    </div>
  );
}
