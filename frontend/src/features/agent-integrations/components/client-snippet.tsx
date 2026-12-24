'use client';

import { useMemo, useState } from 'react';
import { Check, Copy, Info } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/button';
import { SegmentedButton } from '@/components/segmented-button';
import {
  generateClientSnippets,
  resolveMcpEndpointUrl,
  type ClientSnippet as Snippet,
  type McpClientKind,
} from '../lib/config-snippets';
import styles from './client-snippet.module.css';

/** The snippets' own labels are English; only product names and file names are kept. */
function useClientName() {
  const t = useTranslations('workspace.integrations');
  return (snippet: Snippet) => (snippet.id === 'http' ? t('clientOther') : snippet.label);
}

export function ClientPicker({
  value,
  onChange,
}: {
  value: McpClientKind;
  onChange: (value: McpClientKind) => void;
}) {
  const t = useTranslations('workspace.integrations');
  const clientName = useClientName();
  // Only the labels are read here, so no key or address is needed.
  const items = generateClientSnippets({ mcpUrl: '', token: '' }).map((snippet) => ({
    id: snippet.id,
    label: clientName(snippet),
  }));

  return (
    <SegmentedButton
      aria-label={t('mcpClientAria')}
      items={items}
      selectedKeys={[value]}
      onSelectionChange={([next]) => onChange(next)}
      className={styles.picker}
    />
  );
}

/** The setup text for one tool, with the key in it. The key stays in memory only. */
export function ClientSnippet({
  token,
  client,
  onCopied,
}: {
  token: string;
  client: McpClientKind;
  onCopied: () => void;
}) {
  const t = useTranslations('workspace.integrations');
  const snippets = useMemo(
    () => generateClientSnippets({ mcpUrl: resolveMcpEndpointUrl(), token }),
    [token]
  );
  const snippet = snippets.find((s) => s.id === client) ?? snippets[0];
  // Tied to the text it was said about, so it goes away with it.
  const [result, setResult] = useState<{ code: string; ok: boolean } | null>(null);
  const outcome = result?.code === snippet.code ? result.ok : null;
  const hint =
    snippet.id === 'claude-code'
      ? t('hintTerminal')
      : snippet.id === 'http'
        ? t('hintOther')
        : snippet.filenameOrHint;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(snippet.code);
      setResult({ code: snippet.code, ok: true });
      onCopied();
    } catch {
      setResult({ code: snippet.code, ok: false });
    }
  };

  return (
    <div className={styles.snippet}>
      <div className={styles.header}>
        <span className={styles.hint}>{hint}</span>
        <Button variant="tonal" size="s" icon={outcome ? <Check /> : <Copy />} onPress={copy}>
          {outcome ? t('copied') : t('copy')}
        </Button>
      </div>
      <pre className={styles.code} tabIndex={0} aria-label={t('snippetAria')}>
        <code>{snippet.code}</code>
      </pre>
      <p className={styles.status} role="status">
        {outcome === false ? (
          <>
            <Info aria-hidden="true" />
            {t('copyFailed')}
          </>
        ) : null}
      </p>
    </div>
  );
}
