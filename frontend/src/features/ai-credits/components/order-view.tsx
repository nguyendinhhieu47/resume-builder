/**
 * @file order-view.tsx
 * @description One purchase: how to pay, whether the money has come, and what came of it.
 */

'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowLeft, CircleCheck, CircleAlert, Clock, LoaderCircle, LogIn } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';

import { Card } from '@/components/card';
import { LinkButton } from '@/components/link-button';
import { NativeButton } from '@/components/native-button';
import { PageHeader } from '@/components/page-header';
import { DelayedSkeletonContainer, Skeleton } from '@/components/skeleton';
import type { Order } from '@/contracts/billing.contract';
import { formatLocalizedDate } from '@/i18n/locales';
import { loginPath } from '@/lib/redirect';
import type { StatusRole } from '@/lib/status-role';

import { useCredits } from '../hooks/use-credits';
import { useOrder } from '../hooks/use-order';
import { creditsLeft } from '../lib/ezcv-access';
import { knownPack } from '../lib/history-text';
import { formatVnd } from '../lib/money';
import type { OrderSnapshot } from '../lib/order-watch';
import { clock, orderView, secondsLeft, type OrderKind } from '../lib/order-view';
import { CREDITS_PATH, backLabel, orderPath, shopPath } from '../lib/shop-paths';
import { Notice } from './notice';
import styles from './order-view.module.css';
import { PaymentDetails } from './payment-details';
import srOnly from './sr-only.module.css';
import { SupportLine } from './support-line';

export interface OrderViewProps {
  id: string;
  /** Where the person came from: a checked path, or null. */
  from: string | null;
}

export function OrderView({ id, from }: OrderViewProps) {
  const t = useTranslations('billing.order');
  const { order, check, ...state } = useOrder(id);

  return (
    <div className={styles.page}>
      <PageHeader title={t('title')} />
      {order ? (
        <OrderCard order={order} state={state} check={check} from={from} />
      ) : (
        <NoOrder status={state.status} id={id} from={from} />
      )}
    </div>
  );
}

/** Being read, or not to be shown. */
function NoOrder({ status, id, from }: OrderViewProps & Pick<OrderSnapshot, 'status'>) {
  const t = useTranslations('billing.order');
  const tBilling = useTranslations('billing');

  if (status === 'loading' || status === 'ready') {
    return (
      <DelayedSkeletonContainer className={styles.card} ariaLabel={t('loading')}>
        <Skeleton height={420} radius={28} />
      </DelayedSkeletonContainer>
    );
  }
  return (
    <div role="alert" className={styles.card}>
      {status === 'signed-out' ? (
        <Notice
          action={
            <LinkButton size="s" icon={<LogIn />} href={loginPath(orderPath(id, from))}>
              {tBilling('signIn')}
            </LinkButton>
          }
        >
          {t('signedOut')}
        </Notice>
      ) : status === 'not-found' ? (
        <Notice
          status="warning"
          action={
            <LinkButton size="s" href={CREDITS_PATH}>
              {t('backToCredits')}
            </LinkButton>
          }
        >
          <b>{t('notFound')}.</b> {t('notFoundText')}
        </Notice>
      ) : (
        <Notice status="warning">{t('unavailable')}</Notice>
      )}
    </div>
  );
}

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

/** Nothing more is expected to happen. */
const isFinal = (kind: OrderKind) => kind === 'paid' || kind === 'paidElsewhere' || kind === 'refunded';

interface OrderCardProps {
  order: Order;
  state: Omit<OrderSnapshot, 'order'>;
  check: () => Promise<void>;
  from: string | null;
}

function OrderCard({ order, state, check, from }: OrderCardProps) {
  const t = useTranslations('billing.order');
  const tBilling = useTranslations('billing');
  const locale = useLocale();
  const { kind, canPay, credits, excessVnd } = orderView(order, state.asOf);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const shownKind = useRef(kind);

  useEffect(() => {
    if (shownKind.current === kind) return;
    shownKind.current = kind;
    // What had the focus went away with the payment details.
    if (document.activeElement === document.body) titleRef.current?.focus({ preventScroll: true });
  }, [kind]);

  const known = knownPack(order.pack);
  const amount = tBilling('amount', { count: order.credits });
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
        {t('shortText', {
          received: formatVnd(order.receivedVnd, locale),
          missing: formatVnd(order.missingVnd, locale),
        })}{' '}
        {support}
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
  const isSupportSaid = !['waiting', 'expired', 'paid', 'refunded'].includes(kind) || excessVnd > 0;

  return (
    <Card className={styles.card}>
      <p className={styles.summary}>
        {[known && tBilling(`packs.${known}`), amount, formatVnd(order.priceVnd, locale)].filter(Boolean).join(' · ')}
      </p>

      <div className={styles.state} data-status={TONES[kind]}>
        <StateIcon kind={kind} />
        <div className={styles.stateText}>
          <div className={styles.stateHead}>
            {/* There from the start, so that the arrival of the money is read out. */}
            <div role="status">
              <h2 ref={titleRef} tabIndex={-1} className={styles.stateTitle}>
                {title}
              </h2>
            </div>
            {kind === 'waiting' ? (
              <TimeLeft expiresAt={order.expiresAt} clockOffsetMs={state.clockOffsetMs} />
            ) : null}
          </div>
          {kind === 'paid' ? <Balance /> : null}
          {text[kind] ? <p>{text[kind]}</p> : null}
          {order.refundedVnd > 0 ? <p>{t('refundedText', { amount: formatVnd(order.refundedVnd, locale) })}</p> : null}
          <CheckAgain kind={kind} isBehind={state.isBehind} check={check} />
        </div>
      </div>

      {canPay && order.bank ? <PaymentDetails order={order} bank={order.bank} /> : null}

      <Ways kind={kind} order={order} from={from} />

      {isSupportSaid ? null : (
        <p className={styles.support}>
          {t('help')} {support}
        </p>
      )}
    </Card>
  );
}

function StateIcon({ kind }: { kind: OrderKind }) {
  if (kind === 'waiting') return <LoaderCircle className={styles.spinner} aria-hidden="true" />;
  if (isFinal(kind)) return <CircleCheck aria-hidden="true" />;
  return kind === 'short' || kind === 'shortUnclear' ? <CircleAlert aria-hidden="true" /> : <Clock aria-hidden="true" />;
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

/** Whether what is shown is up to date, and a way to ask when the page does not by itself. */
function CheckAgain({ kind, isBehind, check }: { kind: OrderKind; isBehind: boolean; check: () => Promise<void> }) {
  const t = useTranslations('billing.order');
  const [isPressed, setPressed] = useState(false);
  const [checkedKind, setCheckedKind] = useState<OrderKind | null>(null);
  const isWaiting = kind === 'waiting';
  const isDone = isFinal(kind);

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
    <div className={styles.check}>
      {isWaiting || isDone ? null : (
        <NativeButton variant="outlined" className={styles.onState} isLoading={isPressed} onClick={() => void press()}>
          {t('check')}
        </NativeButton>
      )}
      <p role="status">{note}</p>
    </div>
  );
}

/** Where to go from here. A paid order offers no further payment. */
function Ways({ kind, order, from }: { kind: OrderKind; order: Order; from: string | null }) {
  const t = useTranslations('billing.order');
  const isDone = isFinal(kind);
  const target = from ?? CREDITS_PATH;
  const canRenew = kind === 'expired' || kind === 'old';
  const label = backLabel(target);

  return (
    <div className={styles.ways}>
      <LinkButton href={target} variant={isDone ? 'filled' : 'text'} className={isDone ? undefined : styles.back} icon={from ? <ArrowLeft /> : undefined}>
        {t(label)}
      </LinkButton>
      {isDone && label !== 'backToCredits' ? (
        <LinkButton href={CREDITS_PATH} variant="tonal">
          {t('backToCredits')}
        </LinkButton>
      ) : null}
      {canRenew ? (
        <LinkButton href={shopPath('/pricing', { pack: order.pack, from })} variant="tonal">
          {t('newOrder')}
        </LinkButton>
      ) : null}
    </div>
  );
}
