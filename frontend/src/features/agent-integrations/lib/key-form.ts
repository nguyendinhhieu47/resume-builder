export interface KeyFormErrors {
  name: 'short' | 'long' | null;
  scopes: 'none' | null;
}

/** What stops a key from being created. */
export function keyFormErrors(name: string, scopes: readonly string[]): KeyFormErrors {
  const clean = name.trim();
  // The server measures the name in bytes.
  const tooLong = new TextEncoder().encode(clean).length > 120;
  return {
    name: clean.length < 2 ? 'short' : tooLong ? 'long' : null,
    // The server reads an empty list as "everything".
    scopes: scopes.length === 0 ? 'none' : null,
  };
}
