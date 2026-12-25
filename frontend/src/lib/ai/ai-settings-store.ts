/**
 * @file ai-settings-store.ts
 * @description The chosen AI, kept in this browser without its key. A question reads it here when
 * it is sent, so it also counts for one that is sent the moment the panel opens.
 */

import {
  clearByokKeys,
  getByokKey,
  migrateLegacyApiKey,
  setByokKey,
} from '@/lib/ai/byok-key-store';
import {
  readScopedJson,
  registerWorkspaceCleanupHook,
  WORKSPACE_KEYS,
  writeScopedJson,
} from '@/lib/workspace/storage';
import {
  changeAiSettings,
  NO_AI_SETTINGS,
  savedProvider,
  storedAiSettings,
  type AiSettings,
  type AiSettingsChange,
  type SavedAiSettings,
} from './ai-settings';

let cached: SavedAiSettings | null = null;
const listeners = new Set<() => void>();

// Keys live in memory only; drop them whenever workspace data is cleared.
registerWorkspaceCleanupHook(() => {
  clearByokKeys();
  cached = null;
  listeners.forEach((listener) => listener());
}, { whenSessionEnds: true });

/** What the person saved. `resolveProvider` says which AI answers when they have not chosen one. */
export function getAiSettings(): SavedAiSettings {
  if (cached) return cached;
  const saved = readScopedJson<Partial<AiSettings>>(WORKSPACE_KEYS.aiSettings, {});
  const { settings, migrated } = migrateLegacyApiKey(saved);
  if (migrated) writeScopedJson(WORKSPACE_KEYS.aiSettings, settings);
  const provider = savedProvider(settings);
  cached = { ...NO_AI_SETTINGS, ...settings, provider, apiKey: provider ? getByokKey(provider) : '' };
  return cached;
}

export function updateAiSettings(change: AiSettingsChange): void {
  cached = changeAiSettings(getAiSettings(), change, getByokKey);
  if ('apiKey' in change && cached.provider) setByokKey(cached.provider, cached.apiKey);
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
export const defaultAiSettings = () => NO_AI_SETTINGS;
