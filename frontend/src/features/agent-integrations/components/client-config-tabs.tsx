'use client';

import React, { useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Check, Copy } from 'lucide-react';
import {
  generateClientSnippets,
  resolveMcpEndpointUrl,
  type McpClientKind,
} from '../lib/config-snippets';
import styles from './client-config-tabs.module.css';

export interface ClientConfigTabsProps {
  token: string;
  mcpUrl?: string;
}

export function ClientConfigTabs({ token, mcpUrl }: ClientConfigTabsProps) {
  const t = useTranslations('workspace.integrations');
  const [activeId, setActiveId] = useState<McpClientKind>('claude-code');
  const [copied, setCopied] = useState(false);

  const snippets = useMemo(
    () =>
      generateClientSnippets({
        mcpUrl: mcpUrl ?? resolveMcpEndpointUrl(),
        token,
      }),
    [mcpUrl, token]
  );

  const active = snippets.find((s) => s.id === activeId) ?? snippets[0];

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(active.code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard API unavailable
    }
  };

  return (
    <div className={styles.wrapper}>
      <div className={styles.tabs} role="tablist" aria-label={t('mcpClientAria')}>
        {snippets.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={item.id === active.id}
            className={`${styles.tabBtn} ${item.id === active.id ? styles.tabBtnActive : ''}`}
            onClick={() => {
              setActiveId(item.id);
              setCopied(false);
            }}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div className={styles.codeCard}>
        <div className={styles.codeHeader}>
          <span>{active.filenameOrHint}</span>
          <button type="button" className={styles.copyBtn} onClick={handleCopy}>
            {copied ? <Check size={12} /> : <Copy size={12} />}
            <span>{copied ? t('copied') : t('copy')}</span>
          </button>
        </div>
        <pre className={styles.pre}>
          <code>{active.code}</code>
        </pre>
      </div>
    </div>
  );
}
