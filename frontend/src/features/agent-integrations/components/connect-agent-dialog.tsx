'use client';

import React, { useEffect, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import { Plug, X } from 'lucide-react';
import type { IssuedAgentToken } from '@/contracts/agent.contract';
import { formatLocalizedDateTime } from '@/i18n/locales';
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
  const locale = useLocale();
  const t = useTranslations('workspace.integrations');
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
      setError(err instanceof Error ? err.message : t('pairingError'));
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
        aria-label={t('dialogAria')}
        onClick={(e) => e.stopPropagation()}
      >
        <div className={styles.header}>
          <div>
            <h3 className={styles.title}>{t('dialogTitle')}</h3>
            <p className={styles.subtitle}>{t('dialogSubtitle')}</p>
          </div>
          <button type="button" className={styles.closeBtn} onClick={onClose} aria-label={t('close')}>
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
                {t('scopeCurrent')}
              </button>
              <button
                type="button"
                className={`${styles.pillOption} ${scopeMode === 'workspace' ? styles.pillOptionActive : ''}`}
                onClick={() => setScopeMode('workspace')}
              >
                {t('scopeWorkspace')}
              </button>
            </div>

            <button
              type="button"
              className={styles.generateBtn}
              onClick={handleGenerate}
              disabled={creating}
            >
              <Plug size={13} />
              <span>{creating ? t('generatingBtn') : t('generatePairing')}</span>
            </button>
          </div>
        </div>

        {error ? <div className={styles.errorBox}>{error}</div> : null}

        {issued ? (
          <div className={styles.tokenBox}>
            <div className={styles.tokenWarning}>
              {t('tokenWarning', { prefix: issued.token.tokenPrefix })}
            </div>
            <ClientConfigTabs token={issued.rawToken} />
          </div>
        ) : null}

        {pairings.length > 0 ? (
          <div className={styles.listSection}>
            <div className={styles.listTitle}>{t('activePairings', { count: pairings.length })}</div>
            {pairings.map((p) => (
              <div key={p.id} className={styles.pairingItem}>
                <div>
                  <div className={styles.pairingName}>
                    {p.clientName || p.name}
                  </div>
                  <div className={styles.pairingMeta}>
                    {p.tokenPrefix}… · {p.documentId ? t('scopedOneCv') : t('scopedWorkspace')} ·{' '}
                    {p.lastUsedAt
                      ? t('lastUsed', { date: formatLocalizedDateTime(p.lastUsedAt, locale) })
                      : t('waitingAgent')}
                  </div>
                </div>
                <button
                  type="button"
                  className={styles.disconnectBtn}
                  onClick={() => void revokePairing(p.id)}
                >
                  {t('disconnect')}
                </button>
              </div>
            ))}
          </div>
        ) : null}

        {isGuest ? (
          <div className={styles.guestBanner}>
            <span>{t('guestNotice')}</span>
            <Link href="/register" className={styles.guestLink}>
              {t('signInToLink')}
            </Link>
          </div>
        ) : null}
      </div>
    </div>
  );
}
