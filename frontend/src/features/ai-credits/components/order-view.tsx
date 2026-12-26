/**
 * @file order-view.tsx
 * @description One purchase: how to pay, whether the money has come, and what came of it.
 */

'use client';

import { ArrowLeft, LogIn } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { Card } from '@/components/card';
import { LinkButton } from '@/components/link-button';
import { PageHeader } from '@/components/page-header';
import { DelayedSkeletonContainer, Skeleton } from '@/components/skeleton';
import type { Order } from '@/contracts/billing.contract';
import { loginPath } from '@/lib/redirect';

import { useOrder } from '../hooks/use-order';
import type { OrderSnapshot } from '../lib/order-watch';
import { isFinal, orderView } from '../lib/order-view';
import { CREDITS_PATH, backLabel, orderPath } from '../lib/shop-paths';
import { Notice } from './notice';
import { OrderState, isSupportSaid } from './order-state';
import { OrderSummary } from './order-summary';
import styles from './order-view.module.css';
import { PaymentQr } from './payment-qr';
import { SupportLine } from './support-line';
import { TransferDetails } from './transfer-details';

export interface OrderViewProps {
  id: string;
  /** Where the person came from: a checked path, or null. */
  from: string | null;
}

export function OrderView({ id, from }: OrderViewProps) {
  const t = useTranslations('billing.order');
  const { order, check, ...state } = useOrder(id);
  const target = from ?? CREDITS_PATH;
  // A finished order offers its ways on where it says so.
  const isDone = order !== null && isFinal(orderView(order, state.asOf).kind);

  return (
    <div className={styles.page}>
      <div>
        {isDone ? null : (
          <LinkButton href={target} variant="text" className={styles.back} icon={<ArrowLeft />}>
            {t(backLabel(target))}
          </LinkButton>
        )}
        <PageHeader title={t('title')} />
      </div>
      {order ? (
        <OrderDetails order={order} state={state} check={check} from={from} />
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
      <DelayedSkeletonContainer className={styles.paying} ariaLabel={t('loading')}>
        <Skeleton className={styles.state} height={84} radius={28} />
        <Skeleton className={styles.details} height={440} radius={28} />
        <Skeleton className={styles.qr} height={540} radius={28} />
      </DelayedSkeletonContainer>
    );
  }
  return (
    <div role="alert" className={styles.narrow}>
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

interface OrderDetailsProps {
  order: Order;
  state: Omit<OrderSnapshot, 'order'>;
  check: () => Promise<void>;
  from: string | null;
}

/**
 * The state comes first and stays where it is in the document while the rest changes around it, so
 * that the arrival of the money is read out. On a phone the text to copy comes before the QR code,
 * because a phone cannot scan its own screen.
 */
function OrderDetails({ order, state, check, from }: OrderDetailsProps) {
  const t = useTranslations('billing.order');
  const view = orderView(order, state.asOf);
  const help = isSupportSaid(view) ? null : (
    <p className={styles.help}>
      {t('help')} <SupportLine email={order.supportEmail} code={order.code} />
    </p>
  );
  const bank = view.canPay ? order.bank : null;

  return (
    <div className={bank ? styles.paying : styles.told}>
      <OrderState className={styles.state} order={order} view={view} state={state} check={check} from={from} />
      {bank ? (
        <>
          <Card className={styles.details}>
            <TransferDetails order={order} bank={bank} />
            {help}
          </Card>
          <Card className={styles.qr}>
            <PaymentQr order={order} bank={bank} />
          </Card>
        </>
      ) : (
        <Card className={styles.details}>
          <OrderSummary order={order} />
          {help}
        </Card>
      )}
    </div>
  );
}
