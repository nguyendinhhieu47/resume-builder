'use client';

import React, { useEffect, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { Plug, X } from 'lucide-react';
import type { IssuedAgentToken } from '@/contracts/agent.contract';
import {
  getClientSessionSnapshot,
  getServerSessionSnapshot,
  subscribeClientSession,
} from '@/lib/auth/client-session';
import { useAgentPairings } from '../hooks/use-agent-tokens';
import { ClientConfigTabs } from './client-config-tabs';
import styles from './connect-agent-dialog.module.css';

export interface ConnectAgentDialogProps {
  open: boolean;
  onClose: () => void;
  documentId?: string;
  ensureDocumentId: () => Promise<string>;
}

export function ConnectAgentDialog({
  open,
  onClose,
  documentId,
  ensureDocumentId,
}: ConnectAgentDialogProps) {
  const sessionUser = useSyncExternalStore(
    subscribeClientSession,
    getClientSessionSnapshot,
    getServerSessionSnapshot
  );
  const isGuest = !sessionUser || Boolean(sessionUser.isAnonymous);

  const { pairings, refresh, createPairing, revokePairing } = useAgentPairings();
  const [scopeMode, setScopeMode] = useState<'current' | 'workspace'>('current');
  const [issued, setIssued] = useState<IssuedAgentToken | null>(null);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      void refresh();
    }
  }, [open, refresh]);

  if (!open) return null;

  const handleGenerate = async () => {
    setError(null);
    setCreating(true);
    try {
      const resolvedDocId = scopeMode === 'current' ? await ensureDocumentId() : documentId;
      const result = await createPairing({
        name: scopeMode === 'current' ? 'Workbench CV Session' : 'Workspace Session',
        documentId: scopeMode === 'current' ? resolvedDocId ?? null : null,
        scopes: ['documents:read', 'documents:write'],
      });
      setIssued(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create agent pairing');
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className={styles.backdrop} onClick={onClose}>
      <div
        className={styles.dialog}
        role="dialog"
        aria-modal="true"
        aria-label="Connect AI Agent via MCP"
        onClick={(e) => e.stopPropagation()}
      >
        <div className={styles.header}>
          <div>
            <h3 className={styles.title}>Connect AI Agent (MCP)</h3>
            <p className={styles.subtitle}>
              Pair Claude Code, Codex, Antigravity, or Cursor to read and update this CV with automatic safety snapshots.
            </p>
          </div>
          <button type="button" className={styles.closeBtn} onClick={onClose} aria-label="Close">
            <X size={14} />
          </button>
        </div>

        <div className={styles.controls}>
          <div className={styles.row}>
            <div className={styles.scopeToggle}>
              <button
                type="button"
                className={`${styles.pillOption} ${scopeMode === 'current' ? styles.pillOptionActive : ''}`}
                onClick={() => setScopeMode('current')}
              >
                This CV only (Recommended)
              </button>
              <button
                type="button"
                className={`${styles.pillOption} ${scopeMode === 'workspace' ? styles.pillOptionActive : ''}`}
                onClick={() => setScopeMode('workspace')}
              >
                All documents
              </button>
            </div>

            <button
              type="button"
              className={styles.generateBtn}
              onClick={handleGenerate}
              disabled={creating}
            >
              <Plug size={13} />
              <span>{creating ? 'Generating...' : 'Generate Pairing Token'}</span>
            </button>
          </div>
        </div>

        {error ? <div className={styles.errorBox}>{error}</div> : null}

        {issued ? (
          <div className={styles.tokenBox}>
            <div className={styles.tokenWarning}>
              Copy this setup snippet now — the pairing token ({issued.token.tokenPrefix}…) is shown once and expires after 2h idle (24h max).
            </div>
            <ClientConfigTabs token={issued.rawToken} />
          </div>
        ) : null}

        {pairings.length > 0 ? (
          <div className={styles.listSection}>
            <div className={styles.listTitle}>Active Pairings ({pairings.length})</div>
            {pairings.map((p) => (
              <div key={p.id} className={styles.pairingItem}>
                <div>
                  <div className={styles.pairingName}>
                    {p.clientName || p.name}
                  </div>
                  <div className={styles.pairingMeta}>
                    {p.tokenPrefix}… · {p.documentId ? 'Scoped to 1 CV' : 'Workspace'} ·{' '}
                    {p.lastUsedAt
                      ? `Last used ${new Date(p.lastUsedAt).toLocaleTimeString()}`
                      : 'Waiting for agent'}
                  </div>
                </div>
                <button
                  type="button"
                  className={styles.disconnectBtn}
                  onClick={() => void revokePairing(p.id)}
                >
                  Disconnect
                </button>
              </div>
            ))}
          </div>
        ) : null}

        {isGuest ? (
          <div className={styles.guestBanner}>
            <span>Guest sessions keep data for 90 days. Save your account to keep CVs permanently and create long-lived PATs.</span>
            <Link href="/register" className={styles.guestLink}>
              Save Account
            </Link>
          </div>
        ) : null}
      </div>
    </div>
  );
}
