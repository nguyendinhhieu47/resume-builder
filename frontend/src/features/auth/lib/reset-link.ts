/**
 * @file reset-link.ts
 * @description The token in the address that the button of a reset email opens. It stands after
 * the #, so that no server and no log gets it.
 */

const PREFIX = '#token=';

/** Null without a link. A damaged token still counts as one: the server refuses it, and the page says so. */
export function readResetToken(hash: string): string | null {
  return hash.startsWith(PREFIX) ? hash.slice(PREFIX.length) : null;
}
