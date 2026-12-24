/**
 * Sends the writes of one item in the order they were made, so that the server ends up with the
 * last one, and tells each caller whether a newer write is already waiting.
 */
export function createSerialWrites() {
  const last = new Map<string, Promise<unknown>>();

  return {
    run<T>(id: string, write: () => Promise<T>): Promise<{ result: T; isLatest: boolean }> {
      const before = last.get(id) ?? Promise.resolve();
      const current = before.then(write);
      // The next write goes on whatever happened to this one.
      const settled = current.then(
        () => {},
        () => {},
      );
      last.set(id, settled);
      const isLatest = () => last.get(id) === settled;
      const done = () => {
        const latest = isLatest();
        if (latest) last.delete(id);
        return latest;
      };
      return current.then(
        (result) => ({ result, isLatest: done() }),
        (error: unknown) => {
          done();
          throw error;
        },
      );
    },
    /** Whether no write of the item is under way. */
    isIdle: (id: string): boolean => !last.has(id),
  };
}
