/**
 * @file memory.ts
 * @description What this browser remembers about its visitor for the mascot. Nothing of it goes to
 * the server. `storage.ts` removes it with the rest when somebody signs out.
 */

import { MASCOT_KEY } from '../workspace/storage.ts';

/** How the mascot calls people: đại ca, đại tỉ, or a word for anyone. */
export type Address = 'brother' | 'sister' | 'anyone';

export interface MascotMemory {
  /** Took the tour, declined it, or began to write: no greeting any more. */
  hasMet: boolean;
  /** `null` until somebody answers. */
  address: Address | null;
  isHidden: boolean;
}

export const NEW_HERE: MascotMemory = { hasMet: false, address: null, isHidden: false };

const ADDRESSES: readonly unknown[] = ['brother', 'sister', 'anyone'] satisfies Address[];

function parse(raw: string | null): MascotMemory {
  let value: Partial<Record<keyof MascotMemory, unknown>> | null = null;
  try {
    value = JSON.parse(raw ?? 'null');
  } catch {
    // Damaged: as if nothing were there.
  }
  if (typeof value !== 'object' || value === null) return NEW_HERE;
  return {
    hasMet: value.hasMet === true,
    address: ADDRESSES.includes(value.address) ? (value.address as Address) : null,
    isHidden: value.isHidden === true,
  };
}

/** `storage` is a function: which one can change, and even reading `localStorage` can throw. */
export function createMascotMemory(storage: () => Pick<Storage, 'getItem' | 'setItem'>) {
  let snapshot: MascotMemory | null = null;
  const listeners = new Set<() => void>();

  /** `null` when storage is blocked. */
  const stored = (): MascotMemory | null => {
    try {
      return parse(storage().getItem(MASCOT_KEY));
    } catch {
      return null;
    }
  };
  const show = (next: MascotMemory) => {
    snapshot = next;
    listeners.forEach((listener) => listener());
  };
  const getSnapshot = () => (snapshot ??= stored() ?? NEW_HERE);

  return {
    getSnapshot,
    update(patch: Partial<MascotMemory>): void {
      // Another tab may have stored something since this one read it.
      const next = { ...(stored() ?? getSnapshot()), ...patch };
      try {
        storage().setItem(MASCOT_KEY, JSON.stringify(next));
      } catch {
        // Then it lasts until the page is left.
      }
      show(next);
    },
    /** Somebody else is here, or nobody: what counts is what the storage holds by now. */
    forget(): void {
      show(stored() ?? NEW_HERE);
    },
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}
