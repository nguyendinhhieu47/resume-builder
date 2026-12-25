'use client';

import { ChevronDown } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { Button } from '@/components/button';
import { Popover } from '@/components/popover';
import { Radio, RadioGroup } from '@/components/radio-group';
import { TextField } from '@/components/text-field';
import type { AiProvider } from '@/contracts/ai.contract';

import { PROVIDER_FIELDS, type AiSettings, type AiSettingsChange } from '../../lib/ai-settings';
import styles from './provider-picker.module.css';

const PROVIDERS = [
  { id: 'builtin', label: 'providerBuiltin', description: 'providerBuiltinDesc' },
  { id: 'ollama', label: 'providerOllama', description: 'providerOllamaDesc' },
  { id: 'openai', label: 'providerOpenai', description: 'providerOpenaiDesc' },
  { id: 'gemini', label: 'providerGemini', description: 'providerGeminiDesc' },
] as const satisfies ReadonlyArray<{ id: AiProvider; label: string; description: string }>;

export interface ProviderPickerProps {
  settings: AiSettings;
  onChange: (change: AiSettingsChange) => void;
}

/** Which AI answers, and what it needs. The key is never shown, stored or put in an address. */
export function ProviderPicker({ settings, onChange }: ProviderPickerProps) {
  const t = useTranslations('workbench.ai');
  const chosen = PROVIDERS.find(({ id }) => id === settings.provider) ?? PROVIDERS[0];
  const name = t(chosen.label);
  const fields = PROVIDER_FIELDS[chosen.id];

  return (
    <Popover
      aria-label={t('providerTitle')}
      placement="top start"
      trigger={
        <Button variant="text" size="s" icon={<ChevronDown />} aria-label={t('providerButton', { provider: name })}>
          {name}
        </Button>
      }
    >
      <div className={styles.picker}>
        <RadioGroup
          label={t('providerTitle')}
          value={chosen.id}
          onChange={(id) => onChange({ provider: id as AiProvider })}
        >
          {PROVIDERS.map(({ id, label, description }) => (
            <Radio key={id} value={id}>
              <span className={styles.name}>{t(label)}</span>
              <span className={styles.description}>{t(description)}</span>
            </Radio>
          ))}
        </RadioGroup>
        {fields.key ? (
          <TextField
            // A new field for each provider, so that a browser does not offer one's key to another.
            key={chosen.id}
            type="password"
            autoComplete="off"
            label={t('apiKeyLabel', { provider: name })}
            supportingText={t('apiKeyHint', { provider: name })}
            value={settings.apiKey}
            onChange={(apiKey) => onChange({ apiKey: apiKey.trim() })}
          />
        ) : null}
        {fields.model ? (
          <TextField
            label={t('modelLabel')}
            autoComplete="off"
            value={settings.model}
            onChange={(model) => onChange({ model })}
          />
        ) : null}
        {fields.baseUrl ? (
          <TextField
            type="url"
            label={t('baseUrlLabel')}
            autoComplete="off"
            value={settings.baseUrl}
            onChange={(baseUrl) => onChange({ baseUrl })}
          />
        ) : null}
      </div>
    </Popover>
  );
}
