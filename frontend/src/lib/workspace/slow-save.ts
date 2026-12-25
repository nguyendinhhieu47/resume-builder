/** Longer than a save takes when all is well. */
const SLOW_SAVE_MS = 2000;

/** Whether a save under way since then, or a text waiting since then, may not arrive any more. */
export const isTakingLong = (since: number | null): boolean => since !== null && Date.now() - since > SLOW_SAVE_MS;
