/**
 * @file ai-settings.ts
 * @description Which AI the person chose, and what it needs. The key itself lives in memory only
 * (`byok-key-store`).
 */

import type { AiProvider } from '../../contracts/ai.contract.ts';
import { stripPersistedApiKey } from './byok-key-store.ts';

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

/** As stored: without a provider while the person has not chosen one. */
export type SavedAiSettings = Omit<AiSettings, 'provider'> & { provider?: AiProvider };

export const NO_AI_SETTINGS: SavedAiSettings = { apiKey: '', model: '', baseUrl: '' };

export const PROVIDER_FIELDS: Record<AiProvider, { key: boolean; model: boolean; baseUrl: boolean }> = {
  ezcv: { key: false, model: false, baseUrl: false },
  builtin: { key: false, model: false, baseUrl: false },
  openai: { key: true, model: true, baseUrl: true },
  gemini: { key: true, model: true, baseUrl: false },
  ollama: { key: false, model: true, baseUrl: true },
};

/**
 * The choice in what this browser stored. `builtin` used to be stored as the default too, from
 * where nobody can tell whether it was chosen; `others` is written with every choice, so without
 * it `builtin` counts as not chosen. Choosing it again settles that.
 */
export function savedProvider(stored: Partial<AiSettings>): AiProvider | undefined {
  const { provider, others } = stored;
  if (!provider || !Object.hasOwn(PROVIDER_FIELDS, provider)) return undefined;
  return provider === 'builtin' && !others ? undefined : provider;
}

export type AiSettingsChange =
  | { provider: AiProvider }
  | Partial<Pick<AiSettings, 'apiKey' | 'model' | 'baseUrl'>>;

export function changeAiSettings(
  settings: SavedAiSettings,
  change: AiSettingsChange,
  keyOf: (provider: AiProvider) => string,
): SavedAiSettings {
  if (!('provider' in change)) return { ...settings, ...change };
  const { provider, model, baseUrl } = settings;
  if (change.provider === provider) return settings;
  const others = { ...settings.others, ...(provider && { [provider]: { model, baseUrl } }) };
  const chosen = others[change.provider] ?? { model: '', baseUrl: '' };
  return { provider: change.provider, apiKey: keyOf(change.provider), ...chosen, others };
}

/** What may be stored in the browser: everything but the key. */
export const storedAiSettings = (settings: SavedAiSettings) => stripPersistedApiKey(settings);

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

export type RequestSettings = ReturnType<typeof requestSettings>;
