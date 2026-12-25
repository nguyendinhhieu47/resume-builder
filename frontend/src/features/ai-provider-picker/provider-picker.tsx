'use client';

import { ChevronDown } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { Button } from '@/components/button';
import { Popover } from '@/components/popover';
import { Radio, RadioGroup } from '@/components/radio-group';
import { TextField } from '@/components/text-field';
import type { AiProvider } from '@/contracts/ai.contract';
import { CreditLink, EzcvStatus, type AiChoice } from '@/features/ai-credits';
import { PROVIDER_FIELDS } from '@/lib/ai/ai-settings';

import styles from './provider-picker.module.css';

/** `short` is for the button, beside the send button of a phone. */
const PROVIDERS = [
  { id: 'ezcv', label: 'providerEzcv', short: 'providerEzcv', description: null },
  { id: 'builtin', label: 'providerBuiltin', short: 'providerBuiltinShort', description: 'providerBuiltinDesc' },
  { id: 'ollama', label: 'providerOllama', short: 'providerOllama', description: 'providerOllamaDesc' },
  { id: 'openai', label: 'providerOpenai', short: 'providerOpenai', description: 'providerOpenaiDesc' },
  { id: 'gemini', label: 'providerGemini', short: 'providerGemini', description: 'providerGeminiDesc' },
] as const satisfies ReadonlyArray<{ id: AiProvider; label: string; short: string; description: string | null }>;

/** What signing up gives. The server decides; this is only the invitation. */
const FREE_CREDITS = 3;

/** Which AI answers, and what it needs. The key is never shown, stored or put in an address. */
export function ProviderPicker({ choice }: { choice: AiChoice }) {
  const t = useTranslations('workbench.ai');
  const tCredits = useTranslations('credits');
  const { settings, credits, isUndecided, change } = choice;
  const { access } = credits;
  const chosen = PROVIDERS.find(({ id }) => id === settings.provider) ?? PROVIDERS[1];
  const name = t(chosen.label);
  const fields = PROVIDER_FIELDS[chosen.id];
  // Guests are invited to it above the list; a choice that does nothing would be a dead end.
  const offered = PROVIDERS.filter(({ id }) => id !== 'ezcv' || (access !== 'off' && access !== 'guest'));
  const missing = access === 'empty' ? 'buy' : access === 'unconfirmed' ? 'confirm' : null;

  return (
    <Popover
      aria-label={t('providerTitle')}
      placement="top start"
      trigger={
        <Button
          variant="text"
          size="s"
          icon={<ChevronDown />}
          aria-label={isUndecided ? t('providerTitle') : t('providerButton', { provider: name })}
        >
          {/* Not one name now and another when the balance has come. */}
          {isUndecided ? 'AI' : t(chosen.short)}
        </Button>
      }
    >
      <div className={styles.picker}>
        {access === 'guest' ? (
          <section className={styles.invitation}>
            <p className={styles.name}>{t('providerEzcv')}</p>
            <p className={styles.lead}>{tCredits('invite', { count: FREE_CREDITS })}</p>
            <p className={styles.description}>{tCredits('inviteText')}</p>
            <CreditLink action="register" variant="filled" />
          </section>
        ) : null}
        <RadioGroup
          label={t('providerTitle')}
          value={chosen.id}
          onChange={(id) => change({ provider: id as AiProvider })}
        >
          {offered.map(({ id, label, description }) => (
            <Radio key={id} value={id}>
              <span className={styles.name}>{t(label)}</span>
              <span className={styles.description}>
                {description ? t(description) : <EzcvStatus credits={credits} />}
              </span>
            </Radio>
          ))}
        </RadioGroup>
        {missing ? <CreditLink action={missing} /> : null}
        {fields.key ? (
          <TextField
            // A new field for each provider, so that a browser does not offer one's key to another.
            key={chosen.id}
            type="password"
            autoComplete="off"
            label={t('apiKeyLabel', { provider: name })}
            supportingText={t('apiKeyHint', { provider: name })}
            value={settings.apiKey}
            onChange={(apiKey) => change({ apiKey: apiKey.trim() })}
          />
        ) : null}
        {fields.model ? (
          <TextField
            label={t('modelLabel')}
            autoComplete="off"
            value={settings.model}
            onChange={(model) => change({ model })}
          />
        ) : null}
        {fields.baseUrl ? (
          <TextField
            type="url"
            label={t('baseUrlLabel')}
            autoComplete="off"
            value={settings.baseUrl}
            onChange={(baseUrl) => change({ baseUrl })}
          />
        ) : null}
      </div>
    </Popover>
  );
}
