'use client';

import { useId, useRef, useState } from 'react';
import { MoreVertical, Unplug } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { Badge } from '@/components/badge';
import { IconButton } from '@/components/icon-button';
import { MenuButton } from '@/components/menu';
import { Shape } from '@/components/shape';
import type { AgentToken } from '@/contracts/agent.contract';
import { formatLocalizedDateTime } from '@/i18n/locales';
import type { ListStatus } from '../hooks/use-agent-tokens';
import { SCOPE_KEYS, type AgentScope } from '../lib/scopes';
import { expiryState } from '../lib/token-expiry';
import { formatWhen } from './format-when';
import { ListError, ListLoading } from './list-state';
import { RevokeDialog } from './revoke-dialog';
import { useKeyName } from './use-key-name';
import styles from './lists.module.css';

export interface ActiveConnectionsProps {
  /** Long-lived keys and the builder's short-lived pairings alike. */
  tokens: AgentToken[];
  status: ListStatus;
  onRetry: () => void;
  onRevoke: (token: AgentToken) => Promise<void>;
  /** A heading above the list, with the number of keys that still work. */
  heading: (count: number | null) => string;
}

export function ActiveConnections({ tokens, status, onRetry, onRevoke, heading }: ActiveConnectionsProps) {
  const t = useTranslations('workspace.integrations');
  const headingId = useId();
  const [now] = useState(() => new Date());
  const [revoking, setRevoking] = useState<AgentToken | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const working = tokens.filter((token) => expiryState(token.expiresAt, now).kind !== 'expired').length;

  return (
    <section className={styles.section} aria-labelledby={headingId}>
      <h2 id={headingId} className={styles.heading} tabIndex={-1} ref={headingRef}>
        {heading(status === 'ready' ? working : null)}
      </h2>
      {status === 'loading' ? <ListLoading label={t('loadingTokens')} /> : null}
      {status === 'error' ? <ListError message={t('tokensError')} onRetry={onRetry} /> : null}
      {status === 'ready' && tokens.length === 0 ? <p className={styles.empty}>{t('noConnections')}</p> : null}
      {status !== 'loading' && tokens.length > 0 ? (
        <ul className={styles.list}>
          {tokens.map((token) => (
            <ConnectionRow key={token.id} token={token} now={now} onAskRevoke={setRevoking} />
          ))}
        </ul>
      ) : null}
      {revoking ? (
        <RevokeDialog
          token={revoking}
          onRevoke={async (token) => {
            await onRevoke(token);
            // The row and its menu button are gone; wait for the dialog to let go of focus.
            requestAnimationFrame(() => requestAnimationFrame(() => headingRef.current?.focus()));
          }}
          onClose={() => setRevoking(null)}
        />
      ) : null}
    </section>
  );
}

function ConnectionRow({
  token,
  now,
  onAskRevoke,
}: {
  token: AgentToken;
  now: Date;
  onAskRevoke: (token: AgentToken) => void;
}) {
  const locale = useLocale();
  const t = useTranslations('workspace.integrations');
  const isPairing = token.kind === 'pair';
  const { title, alias, full } = useKeyName(token);
  const expiry = expiryState(token.expiresAt, now);
  const permissions = token.scopes.map((scope) =>
    Object.hasOwn(SCOPE_KEYS, scope) ? t(SCOPE_KEYS[scope as AgentScope]) : scope
  );
  const expiryText =
    expiry.kind === 'days'
      ? // A pairing lasts hours, so a count of days would overstate it.
        isPairing && token.expiresAt
        ? t('expiresAt', { date: formatLocalizedDateTime(token.expiresAt, locale) })
        : t('daysLeft', { days: expiry.days })
      : expiry.kind === 'never'
        ? t('expiryNone')
        : null;
  const state =
    expiry.kind === 'expired'
      ? { status: 'closed' as const, label: t('statusExpired') }
      : token.lastUsedAt
        ? { status: 'success' as const, label: t('statusConnected') }
        : { status: 'neutral' as const, label: t('waitingAgent') };
  const action = t(isPairing ? 'disconnect' : 'revoke');

  return (
    <li className={`${styles.row} ${styles.connection}`}>
      <Shape name="clover" size={40} className={styles.avatar}>
        <span aria-hidden="true">{Array.from(title.trim())[0]?.toUpperCase()}</span>
      </Shape>
      <div className={styles.text}>
        <p className={styles.title}>
          {title}
          {alias ? <span className={styles.alias}> ({alias})</span> : null}
        </p>
        <p className={styles.meta}>{permissions.join(' · ')}</p>
        {isPairing ? (
          <p className={styles.meta}>
            {t('pairingKind')} · {t(token.documentId ? 'scopedOneCv' : 'scopedWorkspace')}
          </p>
        ) : null}
        <p className={styles.meta}>
          <span className={styles.prefix}>{token.tokenPrefix}…</span> ·{' '}
          {token.lastUsedAt
            ? t('lastUsed', { date: formatWhen(token.lastUsedAt, now, locale) })
            : t('neverUsed')}
          {expiryText ? ` · ${expiryText}` : null}
        </p>
      </div>
      <Badge status={state.status} className={styles.badge}>
        {state.label}
      </Badge>
      <MenuButton
        aria-label={t('rowActions', { name: full })}
        placement="bottom end"
        trigger={
          <IconButton aria-label={t('rowActions', { name: full })}>
            <MoreVertical />
          </IconButton>
        }
        items={[
          { id: 'revoke', label: action, icon: <Unplug />, isDanger: true, onAction: () => onAskRevoke(token) },
        ]}
      />
    </li>
  );
}
