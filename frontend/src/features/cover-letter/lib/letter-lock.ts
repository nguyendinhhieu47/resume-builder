/**
 * Which new letters are open. Until the first save such a letter exists only in this browser, and
 * two tabs that open the same one would write over each other. A browser without Web Locks only
 * knows about its own tab.
 */

const held = new Map<string, () => void>();

/** `false` when the letter is open already, here or in another tab. */
export async function holdLetter(id: string): Promise<boolean> {
  if (held.has(id)) return false;
  held.set(id, () => {});
  const locks = typeof navigator === 'undefined' ? undefined : navigator.locks;
  if (!locks) return true;
  const isFree = await new Promise<boolean>((resolve) => {
    locks
      .request(`ezcv-letter:${id}`, { ifAvailable: true }, (lock) => {
        if (!lock) return resolve(false);
        // Held until this promise resolves, or the tab is gone.
        return new Promise<void>((release) => {
          held.set(id, release);
          resolve(true);
        });
      })
      .catch(() => resolve(true));
  });
  if (!isFree) held.delete(id);
  return isFree;
}

export function releaseLetter(id: string): void {
  held.get(id)?.();
  held.delete(id);
}
