/**
 * @file shop-paths.ts
 * @description The addresses of buying credits. Each carries the page the person came from, so that
 * it survives signing up, a reload and signing in again.
 */

import { sanitizeInternalRedirect } from '../../../lib/redirect.ts';

export const CREDITS_PATH = '/settings/credits';
const ORDERS_PATH = `${CREDITS_PATH}/orders`;

/** A page that shows the packs. */
export type ShopPage = '/pricing' | typeof CREDITS_PATH;

/** Pages on the way through a purchase: "back" to one of them would go round in circles. */
const ON_THE_WAY = ['/pricing', ORDERS_PATH, '/login', '/register', '/verify-email', '/forgot-password'];

const isUnder = (path: string, page: string) =>
  path === page || ['/', '?', '#'].some((next) => path.startsWith(page + next));

/** Where the person came from, or null. Anyone can write anything into an address. */
export function returnPath(from: unknown): string | null {
  const path = sanitizeInternalRedirect(typeof from === 'string' ? from : undefined, '');
  return path && !ON_THE_WAY.some((page) => isUnder(path, page)) ? path : null;
}

function withQuery(path: string, query: Record<string, string | null>): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) if (value) params.set(key, value);
  return params.size > 0 ? `${path}?${params}` : path;
}

/** The page with a pack already chosen. */
export function shopPath(page: ShopPage, { pack, from }: { pack: string | null; from: string | null }): string {
  return withQuery(page, { pack, from });
}

export function orderPath(id: string, from: string | null): string {
  return withQuery(`${ORDERS_PATH}/${encodeURIComponent(id)}`, { from });
}

export function loginPath(redirectTo: string): string {
  return withQuery('/login', { redirectTo });
}

export type BackLabel = 'back' | 'backToCv' | 'backToLetter' | 'backToCredits';

/** What the link back is called, by the page it leads to. */
export function backLabel(path: string): BackLabel {
  if (isUnder(path, '/cv-builder')) return 'backToCv';
  if (isUnder(path, '/cover-letter-builder')) return 'backToLetter';
  if (isUnder(path, CREDITS_PATH)) return 'backToCredits';
  return 'back';
}
