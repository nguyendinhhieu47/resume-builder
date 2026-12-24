/**
 * @file ai-settings.ts
 * @description Which AI answers. The key itself lives in memory only (`lib/ai/byok-key-store`).
 */

import type { AiProvider } from '../../../contracts/ai.contract.ts';
import { stripPersistedApiKey } from '../../../lib/ai/byok-key-store.ts';

interface ProviderChoice {
  model: string;
  baseUrl: string;
}

export interface AiSettings extends ProviderChoice {
  provider: AiProvider;
  apiKey: string;
  /** Model and address of the providers that are not chosen now. */
  others?: Partial<Record<AiProvider, ProviderChoice>>;
}

export const DEFAULT_AI_SETTINGS: AiSettings = { provider: 'builtin', apiKey: '', model: '', baseUrl: '' };

export const PROVIDER_FIELDS: Record<AiProvider, { key: boolean; model: boolean; baseUrl: boolean }> = {
  builtin: { key: false, model: false, baseUrl: false },
  openai: { key: true, model: true, baseUrl: true },
  gemini: { key: true, model: true, baseUrl: false },
  ollama: { key: false, model: true, baseUrl: true },
};

export type AiSettingsChange =
  | { provider: AiProvider }
  | Partial<Pick<AiSettings, 'apiKey' | 'model' | 'baseUrl'>>;

export function changeAiSettings(
  settings: AiSettings,
  change: AiSettingsChange,
  keyOf: (provider: AiProvider) => string,
): AiSettings {
  if (!('provider' in change)) return { ...settings, ...change };
  const { provider, model, baseUrl } = settings;
  if (change.provider === provider) return settings;
  const others = { ...settings.others, [provider]: { model, baseUrl } };
  const chosen = others[change.provider] ?? { model: '', baseUrl: '' };
  return { provider: change.provider, apiKey: keyOf(change.provider), ...chosen, others };
}

/** What may be stored in the browser: everything but the key. */
export const storedAiSettings = (settings: AiSettings) => stripPersistedApiKey(settings);

/** What a question carries: only what the picker shows for this provider. */
export function requestSettings({ provider, apiKey, model, baseUrl }: AiSettings) {
  const fields = PROVIDER_FIELDS[provider];
  return {
    provider,
    apiKey: fields.key ? apiKey : '',
    model: fields.model ? model : '',
    baseUrl: fields.baseUrl ? baseUrl : '',
  };
}
