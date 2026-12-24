/**
 * @file notice-dismissals.ts
 * @description Who has closed the confirm-your-email notice, until the browser session ends.
 */

const KEY = 'ezcv_confirm_notice_closed';

type NoticeStorage = Pick<Storage, 'getItem' | 'setItem'>;

/** `storage` is a function: even reading `sessionStorage` can throw. */
export function createNoticeDismissals(storage: () => NoticeStorage) {
  const closedHere = new Set<string>();
  const listeners = new Set<() => void>();

  return {
    isClosed(userId: string): boolean {
      if (closedHere.has(userId)) return true;
      try {
        return storage().getItem(`${KEY}:${userId}`) !== null;
      } catch {
        return false;
      }
    },
    close(userId: string): void {
      closedHere.add(userId);
      try {
        storage().setItem(`${KEY}:${userId}`, '1');
      } catch {
        // Then it stays closed until the page is left.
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
