'use client';

import { useCallback, useRef, useState } from 'react';
import { Plug } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/button';
import { Dialog } from '@/components/dialog';
import { LinkButton } from '@/components/link-button';
import { Radio, RadioGroup } from '@/components/radio-group';
import type { IssuedAgentToken } from '@/contracts/agent.contract';
import { ApiError } from '@/lib/api-client';
import { hasRegisteredSession } from '@/lib/workspace/types';
import { useAgentPairings } from '../hooks/use-agent-tokens';
import { useLeaveWarning } from '../hooks/use-leave-warning';
import { useSessionUser } from '../hooks/use-session-user';
import type { McpClientKind } from '../lib/config-snippets';
import { ActiveConnections } from './active-connections';
import { ClientPicker, ClientSnippet } from './client-snippet';
import { focusOnAttach } from './focus';
import { SessionEnded } from './session-ended';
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

/** Signing up leads back to the open CV. */
function registerHref(documentId: string | undefined): string {
  if (!documentId) return '/register';
  return `/register?redirectTo=${encodeURIComponent(`/cv-builder?id=${encodeURIComponent(documentId)}`)}`;
}

function PairingDialog({ onClose, documentId, ensureDocumentId }: ConnectAgentDialogProps) {
  const t = useTranslations('workspace.integrations');
  const user = useSessionUser();
  const isGuest = !user || Boolean(user.isAnonymous);
  // Fixed when the dialog opens: a refused refresh clears the cookie that would say it later.
  const [hadAccount] = useState(hasRegisteredSession);
  const [refused, setRefused] = useState(false);
  // A guest whose session lapsed simply gets a new one with the next pairing.
  const onSignedOut = useCallback(() => {
    if (hadAccount) setRefused(true);
  }, [hadAccount]);
  const pairings = useAgentPairings(onSignedOut);
  const ended = refused || (hadAccount && !user);
  const [scopeMode, setScopeMode] = useState<'current' | 'workspace'>('current');
  const [client, setClient] = useState<McpClientKind>('claude-code');
  const [issued, setIssued] = useState<(IssuedAgentToken & { owner: string | null }) | null>(null);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [askedToClose, setAskedToClose] = useState(false);
  const generateRef = useRef<HTMLButtonElement>(null);

  // Shown only to the person it was made for; a guest's first key also creates their session.
  const shown = issued && (issued.owner === null || issued.owner === user?.id) ? issued : null;
  useLeaveWarning(creating || (shown !== null && !copied));

  const generate = async () => {
    setError(null);
    setCopied(false);
    setAskedToClose(false);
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
      // An uncopied key is warned about once; the second Escape or close lets it go.
      onOpenChange={(open) => {
        if (open || creating) return;
        if (shown && !copied && !askedToClose && !ended) setAskedToClose(true);
        else onClose();
      }}
      isDismissable={!creating && !shown}
      closesOnBack
      fullScreenOnMobile
      title={t('dialogTitle')}
      icon={<Plug />}
      closeLabel={t('close')}
    >
      <div className={styles.body}>
        <p className={styles.intro}>{t('dialogSubtitle')}</p>

        {ended ? (
          <SessionEnded redirectTo="/settings/integrations" />
        ) : shown ? (
          <>
            <p className={styles.warning} role="alert" tabIndex={-1} ref={focusOnAttach}>
              {t('tokenWarning', { prefix: shown.token.tokenPrefix })}
            </p>
            <ClientPicker value={client} onChange={setClient} />
            <ClientSnippet token={shown.rawToken} client={client} onCopied={() => setCopied(true)} />
            {askedToClose && !copied ? (
              <p className={styles.error} role="alert">
                {t('closeAgain')}
              </p>
            ) : null}
            <Button
              variant="outlined"
              onPress={() => {
                setIssued(null);
                requestAnimationFrame(() => generateRef.current?.focus());
              }}
              className={styles.action}
            >
              {t('keyDone')}
            </Button>
          </>
        ) : (
          <>
            <RadioGroup
              label={t('scopeAria')}
              value={scopeMode}
              onChange={(mode) => setScopeMode(mode === 'workspace' ? 'workspace' : 'current')}
              isDisabled={creating}
            >
              <Radio value="current">{t('scopeCurrent')}</Radio>
              <Radio value="workspace">{t('scopeWorkspace')}</Radio>
            </RadioGroup>
            <Button
              ref={generateRef}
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

        {ended ? null : (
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
        )}

        {isGuest && !ended ? (
          <div className={styles.guest}>
            <p>{t('guestNotice')}</p>
            <LinkButton href={registerHref(documentId)} variant="text" size="s">
              {t('signInToLink')}
            </LinkButton>
          </div>
        ) : null}
      </div>
    </Dialog>
  );
}
