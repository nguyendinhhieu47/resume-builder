const KEY = 'ezcv_ai_data_notice';

type NoticeStorage = Pick<Storage, 'getItem' | 'setItem'>;

/** Remembers per person that a notice was shown. `storage` is a function: even reading it can throw. */
export function createSeenNotices(storage: () => NoticeStorage | null) {
  const seenHere = new Set<string>();
  const listeners = new Set<() => void>();

  return {
    isSeen(personId: string): boolean {
      if (seenHere.has(personId)) return true;
      try {
        return Boolean(storage()?.getItem(`${KEY}:${personId}`));
      } catch {
        return false;
      }
    },
    markSeen(personId: string): void {
      if (this.isSeen(personId)) return;
      seenHere.add(personId);
      try {
        storage()?.setItem(`${KEY}:${personId}`, '1');
      } catch {
        // Then it is remembered until the page is left.
      }
      listeners.forEach((listener) => listener());
    },
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
