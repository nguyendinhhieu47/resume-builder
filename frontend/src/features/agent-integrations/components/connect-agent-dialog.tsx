'use client';

import { useState } from 'react';
import { Plug } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/button';
import { Dialog } from '@/components/dialog';
import { LinkButton } from '@/components/link-button';
import { SegmentedButton } from '@/components/segmented-button';
import type { IssuedAgentToken } from '@/contracts/agent.contract';
import { ApiError } from '@/lib/api-client';
import { useAgentPairings } from '../hooks/use-agent-tokens';
import { useLeaveWarning } from '../hooks/use-leave-warning';
import { useSessionUser } from '../hooks/use-session-user';
import type { McpClientKind } from '../lib/config-snippets';
import { ActiveConnections } from './active-connections';
import { ClientPicker, ClientSnippet } from './client-snippet';
import styles from './connect-agent-dialog.module.css';

export interface ConnectAgentDialogProps {
  open: boolean;
  onClose: () => void;
  documentId?: string;
  ensureDocumentId: () => Promise<string>;
}

export function ConnectAgentDialog(props: ConnectAgentDialogProps) {
  // Mounted only while open, so every opening reads the list again.
  return props.open ? <PairingDialog {...props} /> : null;
}

function PairingDialog({ onClose, ensureDocumentId }: ConnectAgentDialogProps) {
  const t = useTranslations('workspace.integrations');
  const user = useSessionUser();
  const isGuest = !user || Boolean(user.isAnonymous);
  const pairings = useAgentPairings();
  const [scopeMode, setScopeMode] = useState<'current' | 'workspace'>('current');
  const [client, setClient] = useState<McpClientKind>('claude-code');
  const [issued, setIssued] = useState<(IssuedAgentToken & { owner: string | null }) | null>(null);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  // Shown only to the person it was made for; a guest's first key also creates their session.
  const shown = issued && (issued.owner === null || issued.owner === user?.id) ? issued : null;
  useLeaveWarning(creating || (shown !== null && !copied));

  const generate = async () => {
    setError(null);
    setCopied(false);
    setCreating(true);
    const owner = user?.id ?? null;
    try {
      const current = scopeMode === 'current';
      const result = await pairings.create({
        name: current ? 'Workbench CV Session' : 'Workspace Session',
        documentId: current ? await ensureDocumentId() : null,
        scopes: ['documents:read', 'documents:write'],
      });
      setIssued({ ...result, owner });
    } catch (err) {
      setError(
        err instanceof ApiError && err.code === 'GUEST_PAIRING_LIMIT' ? t('pairingLimit') : t('pairingError')
      );
    } finally {
      setCreating(false);
    }
  };

  return (
    <Dialog
      isOpen
      // Closing while the key is on its way would throw it away unseen.
      onOpenChange={(open) => {
        if (!open && !creating) onClose();
      }}
      isDismissable={!creating && !shown}
      fullScreenOnMobile
      title={t('dialogTitle')}
      icon={<Plug />}
      closeLabel={t('close')}
    >
      <div className={styles.body}>
        <p className={styles.intro}>{t('dialogSubtitle')}</p>

        {shown ? (
          <>
            <p className={styles.warning} role="alert">
              {t('tokenWarning', { prefix: shown.token.tokenPrefix })}
            </p>
            <ClientPicker value={client} onChange={setClient} />
            <ClientSnippet token={shown.rawToken} client={client} onCopied={() => setCopied(true)} />
            <Button variant="outlined" onPress={() => setIssued(null)} className={styles.action}>
              {t('keyDone')}
            </Button>
          </>
        ) : (
          <>
            <SegmentedButton<'current' | 'workspace'>
              aria-label={t('scopeAria')}
              items={[
                { id: 'current', label: t('scopeCurrent') },
                { id: 'workspace', label: t('scopeWorkspace') },
              ]}
              selectedKeys={[scopeMode]}
              onSelectionChange={([mode]) => setScopeMode(mode)}
              isDisabled={creating}
            />
            <Button
              icon={<Plug />}
              onPress={generate}
              isLoading={creating}
              isDisabled={pairings.status === 'loading'}
              className={styles.action}
            >
              {t('generatePairing')}
            </Button>
          </>
        )}

        {error ? (
          <p className={styles.error} role="alert">
            {error}
          </p>
        ) : null}

        <ActiveConnections
          tokens={pairings.tokens}
          status={pairings.status}
          onRetry={pairings.retry}
          onRevoke={async (token) => {
            await pairings.revoke(token.id);
            setIssued((key) => (key?.token.id === token.id ? null : key));
          }}
          heading={(count) =>
            count === null ? t('pairingsTitle') : t('activePairings', { count })
          }
        />

        {isGuest ? (
          <div className={styles.guest}>
            <p>{t('guestNotice')}</p>
            <LinkButton href="/register" variant="text" size="s">
              {t('signInToLink')}
            </LinkButton>
          </div>
        ) : null}
      </div>
    </Dialog>
  );
}
