'use client';

import { useState, useSyncExternalStore } from 'react';
import { LogIn, Plug } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { LinkButton } from '@/components/link-button';
import { PageHeader } from '@/components/page-header';
import { Shape } from '@/components/shape';
import type { AgentToken, IssuedAgentToken } from '@/contracts/agent.contract';
import { useAgentActivity, useAgentPairings, useAgentPats } from '../hooks/use-agent-tokens';
import { useSessionUser } from '../hooks/use-session-user';
import { ActiveConnections } from './active-connections';
import { AgentActivity } from './agent-activity';
import { ConnectSteps } from './connect-steps';
import styles from './integrations-panel.module.css';

const subscribeNothing = () => () => {};

export function IntegrationsPanel() {
  const t = useTranslations('workspace.integrations');
  const user = useSessionUser();
  // The server cannot tell who this is; say nothing about it until the browser has.
  const hydrated = useSyncExternalStore(subscribeNothing, () => true, () => false);

  return (
    <div className={styles.page}>
      <PageHeader title={t('title')} />
      <p className={styles.subtitle}>{t('subtitle')}</p>
      {!hydrated ? null : !user || user.isAnonymous ? (
        <GuestNotice />
      ) : (
        // Another person signing in starts from nothing: no key or list of the last one.
        <SignedIn key={user.id} />
      )}
    </div>
  );
}

function GuestNotice() {
  const t = useTranslations('workspace.integrations');
  return (
    <div className={styles.guest}>
      <Shape name="cookie" size={64} className={styles.guestShape}>
        <Plug aria-hidden="true" />
      </Shape>
      <p className={styles.guestText}>{t('guestPage')}</p>
      <LinkButton href="/register?redirectTo=/settings/integrations" icon={<LogIn />}>
        {t('signIn')}
      </LinkButton>
    </div>
  );
}

function SignedIn() {
  const t = useTranslations('workspace.integrations');
  const pats = useAgentPats();
  const pairings = useAgentPairings();
  const activity = useAgentActivity();
  const [issued, setIssued] = useState<IssuedAgentToken | null>(null);

  const tokens = [...pats.tokens, ...pairings.tokens].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const listStatus =
    pats.status === 'loading' || pairings.status === 'loading'
      ? 'loading'
      : pats.status === 'error' || pairings.status === 'error'
        ? 'error'
        : 'ready';

  const revoke = async (token: AgentToken) => {
    await (token.kind === 'pair' ? pairings : pats).revoke(token.id);
    // A revoked key is of no use to copy any more.
    setIssued((current) => (current?.token.id === token.id ? null : current));
  };

  return (
    <div className={styles.columns}>
      <ConnectSteps
        issued={issued}
        onCreate={async (input) => setIssued(await pats.create(input))}
        onDone={() => setIssued(null)}
      />
      <div className={styles.aside}>
        <ActiveConnections
          tokens={tokens}
          status={listStatus}
          onRetry={() => {
            pats.retry();
            pairings.retry();
          }}
          onRevoke={revoke}
          heading={(count) =>
            count === null ? t('connectionsTitle') : t('connectionsCount', { count })
          }
        />
        <AgentActivity logs={activity.logs} status={activity.status} onRetry={activity.retry} />
      </div>
    </div>
  );
}
