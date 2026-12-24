'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/button';
import { AlertDialog } from '@/components/dialog';
import type { AgentToken } from '@/contracts/agent.contract';
import styles from './revoke-dialog.module.css';
import { useKeyName } from './use-key-name';

/** Asks before a key is revoked; stays open, saying why, until the server confirms. */
export function RevokeDialog({
  token,
  onRevoke,
  onClose,
}: {
  token: AgentToken;
  onRevoke: (token: AgentToken) => Promise<void>;
  onClose: () => void;
}) {
  const t = useTranslations('workspace.integrations');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const isPairing = token.kind === 'pair';
  const { full } = useKeyName(token);

  const confirm = async () => {
    setBusy(true);
    setFailed(false);
    try {
      await onRevoke(token);
      onClose();
    } catch {
      setFailed(true);
      setBusy(false);
    }
  };

  return (
    <AlertDialog
      isOpen
      onOpenChange={(open) => {
        if (!open && !busy) onClose();
      }}
      size="s"
      title={t(isPairing ? 'disconnectTitle' : 'revokeTitle')}
      closeLabel={t('close')}
      actions={
        <>
          <Button variant="text" onPress={onClose} isDisabled={busy}>
            {t('cancel')}
          </Button>
          <Button onPress={confirm} isLoading={busy}>
            {t(isPairing ? 'disconnect' : 'revoke')}
          </Button>
        </>
      }
    >
      <p className={styles.body}>{t('revokeBody', { name: full })}</p>
      {failed ? (
        <p className={styles.error} role="alert">
          {t('revokeError')}
        </p>
      ) : null}
    </AlertDialog>
  );
}
