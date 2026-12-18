/**
 * @file byok-key-store.ts
 * @description In-memory only store for user-supplied (BYOK) LLM API keys.
 * Keys are never written to web storage; a reload clears them by design.
 * Intentionally free of React/Next imports so it runs under plain node tests.
 */

const keys = new Map<string, string>();

export function getByokKey(provider: string): string {
  return keys.get(provider) ?? '';
}

export function setByokKey(provider: string, key: string): void {
  if (key) keys.set(provider, key);
  else keys.delete(provider);
}

export function clearByokKeys(): void {
  keys.clear();
}

export function stripPersistedApiKey<T extends { apiKey?: string }>(
  settings: T
): Omit<T, 'apiKey'> {
  const { apiKey: _apiKey, ...rest } = settings;
  void _apiKey;
  return rest;
}

/**
 * Moves a legacy persisted `apiKey` into the in-memory store (once) and
 * returns the settings without it. `migrated` tells the caller to rewrite
 * storage so the key is removed from disk.
 */
export function migrateLegacyApiKey<T extends { provider?: string; apiKey?: string }>(
  persisted: T
): { settings: Omit<T, 'apiKey'>; migrated: boolean } {
  const migrated = 'apiKey' in persisted;
  if (persisted.apiKey && persisted.provider && !getByokKey(persisted.provider)) {
    setByokKey(persisted.provider, persisted.apiKey);
  }
  return { settings: stripPersistedApiKey(persisted), migrated };
}
