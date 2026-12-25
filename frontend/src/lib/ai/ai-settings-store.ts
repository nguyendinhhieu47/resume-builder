/**
 * @file ai-settings-store.ts
 * @description The chosen AI, kept in this browser without its key. A request reads it here when
 * it is sent, so it also counts for one that is sent the moment a panel opens.
 */

import {
  readScopedJson,
  registerWorkspaceCleanupHook,
  WORKSPACE_KEYS,
  writeScopedJson,
} from '@/lib/workspace/storage';
import {
  changeAiSettings,
  DEFAULT_AI_SETTINGS,
  PROVIDER_FIELDS,
  requestSettings,
  storedAiSettings,
  type AiSettings,
  type AiSettingsChange,
} from './ai-settings';
import { clearByokKeys, getByokKey, migrateLegacyApiKey, setByokKey } from './byok-key-store';

let cached: AiSettings | null = null;
const listeners = new Set<() => void>();

// Keys live in memory only; drop them whenever workspace data is cleared.
registerWorkspaceCleanupHook(() => {
  clearByokKeys();
  cached = null;
  listeners.forEach((listener) => listener());
}, { whenSessionEnds: true });

export function getAiSettings(): AiSettings {
  if (cached) return cached;
  const saved = readScopedJson<Partial<AiSettings>>(WORKSPACE_KEYS.aiSettings, {});
  const { settings, migrated } = migrateLegacyApiKey(saved);
  if (migrated) writeScopedJson(WORKSPACE_KEYS.aiSettings, settings);
  const merged = { ...DEFAULT_AI_SETTINGS, ...settings };
  // Of another version of the page.
  if (!Object.hasOwn(PROVIDER_FIELDS, merged.provider)) merged.provider = 'builtin';
  cached = { ...merged, apiKey: getByokKey(merged.provider) };
  return cached;
}

/** What every request to the AI carries: the chat, the review of a CV and the draft of a letter. */
export function chosenAi() {
  cached = null; // Another tab may have stored another choice.
  return requestSettings(getAiSettings());
}

export function updateAiSettings(change: AiSettingsChange): void {
  cached = changeAiSettings(getAiSettings(), change, getByokKey);
  if ('apiKey' in change) setByokKey(cached.provider, cached.apiKey);
  writeScopedJson(WORKSPACE_KEYS.aiSettings, storedAiSettings(cached));
  listeners.forEach((listener) => listener());
}

export function subscribeAiSettings(listener: () => void): () => void {
  cached = null; // Another tab, or somebody else signed in, may have stored another choice.
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** For server rendering, which knows no choice. */
export const defaultAiSettings = () => DEFAULT_AI_SETTINGS;
