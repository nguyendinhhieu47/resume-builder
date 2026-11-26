'use client';

import React, { useState } from 'react';
import type { IssuedAgentToken } from '@/contracts/agent.contract';
import { restoreDocumentVersionRemote } from '@/lib/workspace/documents-repo';
import { useAgentActivity, useAgentPats } from '../hooks/use-agent-tokens';
import { ClientConfigTabs } from './client-config-tabs';
import styles from './integrations-panel.module.css';

const AVAILABLE_SCOPES = [
  { id: 'documents:read', label: 'documents:read' },
  { id: 'documents:write', label: 'documents:write' },
  { id: 'applications:read', label: 'applications:read' },
  { id: 'applications:write', label: 'applications:write' },
];

export function IntegrationsPanel() {
  const { tokens, loading: tokensLoading, createPat, revokePat } = useAgentPats();
  const { logs, loading: logsLoading } = useAgentActivity();

  const [name, setName] = useState('');
  const [expiresInDays, setExpiresInDays] = useState<number>(90);
  const [scopes, setScopes] = useState<string[]>([
    'documents:read',
    'documents:write',
    'applications:read',
    'applications:write',
  ]);
  const [issued, setIssued] = useState<IssuedAgentToken | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const toggleScope = (scopeId: string) => {
    setScopes((prev) =>
      prev.includes(scopeId) ? prev.filter((s) => s !== scopeId) : [...prev, scopeId]
    );
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2) {
      setError('Token name must be at least 2 characters');
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      const created = await createPat({
        name: name.trim(),
        scopes,
        expiresInDays: expiresInDays > 0 ? expiresInDays : undefined,
      });
      setIssued(created);
      setName('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create token');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRestoreSnapshot = async (docId: string, versionId: string) => {
    setError(null);
    setNotice(null);
    try {
      await restoreDocumentVersionRemote(docId, versionId);
      setNotice('Restored pre-edit snapshot successfully.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to restore snapshot');
    }
  };

  return (
    <div className={styles.page}>
      <div className={styles.hero}>
        <span className={styles.kicker}>MCP · Remote Agent Access</span>
        <h1 className={styles.title}>AI Agent Integrations</h1>
        <p className={styles.subtitle}>
          Create Personal Access Tokens for Claude Code, Codex, Antigravity, or Cursor. Every write made by an agent creates an automatic snapshot beforehand.
        </p>
      </div>

      <section className={styles.card}>
        <h2 className={styles.cardTitle}>Create Personal Access Token</h2>
        <form onSubmit={handleCreate} className={styles.list}>
          <div className={styles.formGrid}>
            <input
              type="text"
              className={styles.input}
              placeholder="Token label (e.g. Claude Code on MacBook)"
              value={name}
              onChange={(e) => setName(e.target.value)}
              disabled={submitting}
            />
            <select
              className={styles.select}
              value={expiresInDays}
              onChange={(e) => setExpiresInDays(Number(e.target.value))}
              disabled={submitting}
            >
              <option value={30}>30 days</option>
              <option value={90}>90 days</option>
              <option value={365}>365 days</option>
              <option value={0}>No expiration</option>
            </select>
            <button
              type="submit"
              className={styles.primaryBtn}
              disabled={submitting || name.trim().length < 2 || scopes.length === 0}
            >
              {submitting ? 'Creating...' : 'Create Token'}
            </button>
          </div>

          <div className={styles.scopesRow}>
            {AVAILABLE_SCOPES.map((s) => (
              <label key={s.id} className={styles.scopePill}>
                <input
                  type="checkbox"
                  checked={scopes.includes(s.id)}
                  onChange={() => toggleScope(s.id)}
                  disabled={submitting}
                />
                <span>{s.label}</span>
              </label>
            ))}
          </div>
        </form>

        {error ? <div className={styles.error}>{error}</div> : null}
        {notice ? <div className={styles.notice}>{notice}</div> : null}

        {issued ? (
          <div className={styles.list}>
            <p className={styles.itemMeta}>
              Token created ({issued.token.tokenPrefix}…). Save or copy the client snippet below — it will not be shown again:
            </p>
            <ClientConfigTabs token={issued.rawToken} />
          </div>
        ) : null}
      </section>

      <section className={styles.card}>
        <h2 className={styles.cardTitle}>Active Tokens ({tokens.length})</h2>
        {tokensLoading ? (
          <p className={styles.empty}>Loading tokens...</p>
        ) : tokens.length === 0 ? (
          <p className={styles.empty}>No Personal Access Tokens created yet.</p>
        ) : (
          <div className={styles.list}>
            {tokens.map((tok) => (
              <div key={tok.id} className={styles.itemRow}>
                <div>
                  <div className={styles.itemTitle}>
                    {tok.name} {tok.clientName ? `(${tok.clientName})` : ''}
                  </div>
                  <div className={styles.itemMeta}>
                    {tok.tokenPrefix}… · {tok.scopes.join(', ')} ·{' '}
                    {tok.lastUsedAt
                      ? `Last used ${new Date(tok.lastUsedAt).toLocaleString()}`
                      : 'Never used'}
                  </div>
                </div>
                <button
                  type="button"
                  className={styles.secondaryBtn}
                  onClick={() => void revokePat(tok.id)}
                >
                  Revoke
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className={styles.card}>
        <h2 className={styles.cardTitle}>Recent Agent Activity</h2>
        {logsLoading ? (
          <p className={styles.empty}>Loading activity...</p>
        ) : logs.length === 0 ? (
          <p className={styles.empty}>No MCP tool calls recorded yet.</p>
        ) : (
          <div className={styles.list}>
            {logs.map((entry) => (
              <div key={entry.id} className={styles.itemRow}>
                <div>
                  <div className={styles.itemTitle}>
                    {entry.clientName || 'MCP Agent'} → {entry.toolName} ({entry.status})
                  </div>
                  <div className={styles.itemMeta}>
                    {new Date(entry.createdAt).toLocaleString()}
                    {entry.targetId ? ` · Doc ${entry.targetId.slice(0, 8)}` : ''}
                  </div>
                </div>
                {entry.targetId && entry.versionId ? (
                  <button
                    type="button"
                    className={styles.secondaryBtn}
                    onClick={() => void handleRestoreSnapshot(entry.targetId!, entry.versionId!)}
                  >
                    Restore Pre-Edit Snapshot
                  </button>
                ) : null}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
