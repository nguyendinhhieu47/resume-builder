'use client';

import React, { useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { DelayedSkeletonContainer, Skeleton } from '@/components/skeleton';
import type { IssuedAgentToken } from '@/contracts/agent.contract';
import { formatLocalizedDateTime } from '@/i18n/locales';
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
  const locale = useLocale();
  const t = useTranslations('workspace.integrations');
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

  const scopeLabelMap: Record<string, string> = {
    'documents:read': t('scopeReadDocs'),
    'documents:write': t('scopeWriteDocs'),
    'applications:read': t('scopeReadApps'),
    'applications:write': t('scopeWriteApps'),
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2) {
      setError(t('tokenNameError'));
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
      setError(err instanceof Error ? err.message : t('createError'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleRestoreSnapshot = async (docId: string, versionId: string) => {
    setError(null);
    setNotice(null);
    try {
      await restoreDocumentVersionRemote(docId, versionId);
      setNotice(t('restoredNotice', { version: versionId.slice(0, 8) }));
    } catch (err) {
      setError(err instanceof Error ? err.message : t('createError'));
    }
  };

  return (
    <div className={styles.page}>
      <div className={styles.hero}>
        <span className={styles.kicker}>{t('kicker')}</span>
        <h1 className={styles.title}>{t('title')}</h1>
        <p className={styles.subtitle}>{t('subtitle')}</p>
      </div>

      <section className={styles.card}>
        <h2 className={styles.cardTitle}>{t('createPatTitle')}</h2>
        <form onSubmit={handleCreate} className={styles.list}>
          <div className={styles.formGrid}>
            <input
              type="text"
              className={styles.input}
              placeholder={t('tokenNamePlaceholder')}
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
              <option value={30}>{t('expiry30')}</option>
              <option value={90}>{t('expiry90')}</option>
              <option value={365}>{t('expiry365')}</option>
              <option value={0}>{t('expiryNone')}</option>
            </select>
            <button
              type="submit"
              className={styles.primaryBtn}
              disabled={submitting || name.trim().length < 2 || scopes.length === 0}
            >
              {submitting ? t('generatingBtn') : t('generatePatBtn')}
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
                <span>{scopeLabelMap[s.id] ?? s.label}</span>
              </label>
            ))}
          </div>
        </form>

        {error ? <div className={styles.error}>{error}</div> : null}
        {notice ? <div className={styles.notice}>{notice}</div> : null}

        {issued ? (
          <div className={styles.list}>
            <p className={styles.itemMeta}>
              {t('patCreatedNotice', { prefix: issued.token.tokenPrefix })}
            </p>
            <ClientConfigTabs token={issued.rawToken} />
          </div>
        ) : null}
      </section>

      <section className={styles.card}>
        <h2 className={styles.cardTitle}>{t('activeTokensTitle', { count: tokens.length })}</h2>
        {tokensLoading ? (
          <DelayedSkeletonContainer className={styles.list} ariaLabel={t('loadingTokens')}>
            {Array.from({ length: 2 }).map((_, idx) => (
              <div key={idx} className={styles.itemRow} aria-hidden="true">
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', flex: 1 }}>
                  <Skeleton width={idx === 0 ? '36%' : '28%'} height={15} radius={5} />
                  <Skeleton width={idx === 0 ? '62%' : '50%'} height={12} radius={4} />
                </div>
                <Skeleton width={68} height={30} radius={9999} />
              </div>
            ))}
          </DelayedSkeletonContainer>
        ) : tokens.length === 0 ? (
          <p className={styles.empty}>{t('noTokens')}</p>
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
                      ? t('lastUsed', { date: formatLocalizedDateTime(tok.lastUsedAt, locale) })
                      : t('neverUsed')}
                  </div>
                </div>
                <button
                  type="button"
                  className={styles.secondaryBtn}
                  onClick={() => void revokePat(tok.id)}
                >
                  {t('revoke')}
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className={styles.card}>
        <h2 className={styles.cardTitle}>{t('recentActivityTitle')}</h2>
        {logsLoading ? (
          <DelayedSkeletonContainer className={styles.list} ariaLabel={t('loadingActivity')}>
            {Array.from({ length: 3 }).map((_, idx) => (
              <div key={idx} className={styles.itemRow} aria-hidden="true">
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', flex: 1 }}>
                  <Skeleton width={idx % 2 === 0 ? '48%' : '40%'} height={15} radius={5} />
                  <Skeleton width="34%" height={12} radius={4} />
                </div>
                <Skeleton width={140} height={30} radius={9999} />
              </div>
            ))}
          </DelayedSkeletonContainer>
        ) : logs.length === 0 ? (
          <p className={styles.empty}>{t('noActivity')}</p>
        ) : (
          <div className={styles.list}>
            {logs.map((entry) => (
              <div key={entry.id} className={styles.itemRow}>
                <div>
                  <div className={styles.itemTitle}>
                    {entry.clientName || 'MCP Agent'} → {entry.toolName} ({entry.status})
                  </div>
                  <div className={styles.itemMeta}>
                    {formatLocalizedDateTime(entry.createdAt, locale)}
                    {entry.targetId ? ` ${t('docPrefix', { id: entry.targetId.slice(0, 8) })}` : ''}
                  </div>
                </div>
                {entry.targetId && entry.versionId ? (
                  <button
                    type="button"
                    className={styles.secondaryBtn}
                    onClick={() => void handleRestoreSnapshot(entry.targetId!, entry.versionId!)}
                  >
                    {t('restoreSnapshot')}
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
