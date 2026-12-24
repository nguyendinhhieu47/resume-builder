'use client';

import { useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Info, KeyRound } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/button';
import { FilterChip } from '@/components/chip';
import { Select } from '@/components/select';
import { Shape } from '@/components/shape';
import { TextField } from '@/components/text-field';
import type { IssuedAgentToken } from '@/contracts/agent.contract';
import { ApiError } from '@/lib/api-client';
import { useLeaveWarning } from '../hooks/use-leave-warning';
import type { McpClientKind } from '../lib/config-snippets';
import { keyFormErrors } from '../lib/key-form';
import { AGENT_SCOPES, SCOPE_KEYS, type AgentScope } from '../lib/scopes';
import { ClientPicker, ClientSnippet } from './client-snippet';
import { focusOnAttach } from './focus';
import styles from './connect-steps.module.css';

type Lifetime = '30' | '90' | '365' | '0';

export interface ConnectStepsProps {
  /** The key just made; it is shown only while it is here. */
  issued: IssuedAgentToken | null;
  onCreate: (input: { name: string; scopes: string[]; expiresInDays?: number }) => Promise<void>;
  onDone: () => void;
}

export function ConnectSteps({ issued, onCreate, onDone }: ConnectStepsProps) {
  const t = useTranslations('workspace.integrations');
  const [client, setClient] = useState<McpClientKind>('claude-code');
  const [scopes, setScopes] = useState<AgentScope[]>([...AGENT_SCOPES]);
  const [name, setName] = useState('');
  const [lifetime, setLifetime] = useState<Lifetime>('90');
  const [tried, setTried] = useState(false);
  const [creating, setCreating] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const scopesErrorId = useId();
  const nameRef = useRef<HTMLInputElement | HTMLTextAreaElement>(null);

  // A key that is being made, or has not been copied, is lost with the page.
  useLeaveWarning(creating || (issued !== null && !copied));

  const errors = keyFormErrors(name, scopes);
  const nameError = !issued && tried && errors.name ? t(errors.name === 'short' ? 'tokenNameError' : 'tokenNameLong') : undefined;

  const toggle = (scope: AgentScope, isSelected: boolean) =>
    setScopes((prev) =>
      AGENT_SCOPES.filter((s) => (s === scope ? isSelected : prev.includes(s)))
    );

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setTried(true);
    if (creating || issued || errors.name || errors.scopes) return;
    setCreating(true);
    setFailure(null);
    setCopied(false);
    try {
      const days = Number(lifetime);
      await onCreate({ name: name.trim(), scopes, expiresInDays: days > 0 ? days : undefined });
      setName('');
      setTried(false);
    } catch (err) {
      setFailure(
        err instanceof ApiError && err.code === 'INVALID_TOKEN_NAME' ? t('tokenNameLong') : t('createError')
      );
    } finally {
      setCreating(false);
    }
  };

  return (
    <form className={styles.steps} onSubmit={submit} noValidate>
      <Step number={1} title={t('stepTool')}>
        <ClientPicker value={client} onChange={setClient} />
      </Step>

      <Step number={2} title={t('stepAccess')}>
        <div
          className={styles.chips}
          role="group"
          aria-label={t('permissionsAria')}
          aria-describedby={tried && errors.scopes ? scopesErrorId : undefined}
        >
          {AGENT_SCOPES.map((scope) => (
            <FilterChip
              key={scope}
              isSelected={scopes.includes(scope)}
              onChange={(isSelected) => toggle(scope, isSelected)}
              isDisabled={creating}
            >
              {t(SCOPE_KEYS[scope])}
            </FilterChip>
          ))}
        </div>
        {tried && errors.scopes ? (
          <p id={scopesErrorId} className={styles.error} role="alert">
            {t('scopesError')}
          </p>
        ) : null}
        <div className={styles.fields}>
          <TextField
            inputRef={nameRef}
            label={t('tokenNameLabel')}
            placeholder={t('tokenNamePlaceholder')}
            value={name}
            onChange={setName}
            maxLength={120}
            isDisabled={creating}
            errorMessage={nameError}
          />
          <Select<Lifetime>
            label={t('expiryLabel')}
            placeholder={t('expiryLabel')}
            selectedKey={lifetime}
            onSelectionChange={setLifetime}
            isDisabled={creating}
            items={[
              { id: '30', label: t('expiry30') },
              { id: '90', label: t('expiry90') },
              { id: '365', label: t('expiry365') },
              { id: '0', label: t('expiryNone') },
            ]}
          />
        </div>
      </Step>

      <Step number={3} title={t('stepKey')}>
        {issued ? (
          <>
            {/* Takes focus from the create button it replaces. */}
            <p className={styles.warning} role="alert" tabIndex={-1} ref={focusOnAttach}>
              <Info aria-hidden="true" />
              <span>{t('keyShownOnce', { prefix: issued.token.tokenPrefix })}</span>
            </p>
            <ClientSnippet token={issued.rawToken} client={client} onCopied={() => setCopied(true)} />
            <Button
              variant="outlined"
              onPress={() => {
                onDone();
                nameRef.current?.focus();
              }}
              className={styles.action}
            >
              {t('keyDone')}
            </Button>
          </>
        ) : (
          <>
            <Button type="submit" icon={<KeyRound />} isLoading={creating} className={styles.action}>
              {t('createKey')}
            </Button>
            {failure ? (
              <p className={styles.error} role="alert">
                {failure}
              </p>
            ) : null}
            <p className={styles.note}>
              <Info aria-hidden="true" />
              <span>{t('keyNote')}</span>
            </p>
          </>
        )}
      </Step>
    </form>
  );
}

function Step({ number, title, children }: { number: number; title: string; children: ReactNode }) {
  const id = useId();
  return (
    <section className={styles.step} aria-labelledby={id}>
      <Shape name="cookie" size={44} className={styles.number}>
        <span aria-hidden="true">{number}</span>
      </Shape>
      <h2 id={id} className={styles.title}>
        {title}
      </h2>
      <div className={styles.body}>{children}</div>
    </section>
  );
}
