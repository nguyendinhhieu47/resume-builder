'use client';

import { useCallback, useSyncExternalStore } from 'react';

const URL_CHANGE_EVENT = 'ezcv:url-change';

/**
 * Parses a single query parameter from a search string and returns it only if
 * it belongs to `allowedValues`; otherwise falls back to `defaultValue`.
 */
export function parseAllowedQueryParam<T extends string>(
  search: string,
  key: string,
  defaultValue: T,
  allowedValues: readonly T[]
): T {
  const params = new URLSearchParams(search);
  const raw = params.get(key);
  if (raw !== null && (allowedValues as readonly string[]).includes(raw)) {
    return raw as T;
  }
  return defaultValue;
}

/**
 * Builds the next relative URL with `key` updated, preserving unrelated query
 * parameters and the URL hash. Deletes `key` when `value === defaultValue`.
 */
export function buildUpdatedSearchUrl(
  pathname: string,
  currentSearch: string,
  hash: string,
  key: string,
  value: string,
  defaultValue: string
): string {
  const params = new URLSearchParams(currentSearch);
  if (value === defaultValue) {
    params.delete(key);
  } else {
    params.set(key, value);
  }
  const qs = params.toString();
  return `${pathname}${qs ? `?${qs}` : ''}${hash}`;
}

function subscribeUrlSearch(onStoreChange: () => void): () => void {
  if (typeof window === 'undefined') {
    return () => {};
  }
  const handler = () => onStoreChange();
  window.addEventListener('popstate', handler);
  window.addEventListener(URL_CHANGE_EVENT, handler);
  return () => {
    window.removeEventListener('popstate', handler);
    window.removeEventListener(URL_CHANGE_EVENT, handler);
  };
}

function getClientSearch(): string {
  if (typeof window === 'undefined') return '';
  return window.location.search;
}

/**
 * Search string the server render (and hydration) should see. Pages pass the query value
 * they received so the first paint already shows it instead of the default.
 */
export function serverSearchSnapshot(key: string, initial: string | string[] | undefined): string {
  const value = Array.isArray(initial) ? initial[0] : initial;
  if (!value) return '';
  return `?${new URLSearchParams({ [key]: value }).toString()}`;
}

/**
 * Shallow-syncs a single allow-listed query parameter via `history.replaceState`,
 * avoiding Next.js RSC round-trips, SSR hydration mismatches, and `<Suspense>` boundaries.
 */
export function useShallowQueryParam<T extends string>(
  key: string,
  options: { defaultValue: T; allowedValues: readonly T[]; initialValue?: string | string[] }
): [T, (next: T) => void] {
  const { defaultValue, allowedValues, initialValue } = options;
  const serverSearch = serverSearchSnapshot(key, initialValue);
  const getServerSearch = useCallback(() => serverSearch, [serverSearch]);
  const search = useSyncExternalStore(subscribeUrlSearch, getClientSearch, getServerSearch);
  const value = parseAllowedQueryParam(search, key, defaultValue, allowedValues);

  const setValue = useCallback(
    (next: T) => {
      if (typeof window === 'undefined') return;
      const safeNext = (allowedValues as readonly string[]).includes(next) ? next : defaultValue;
      const currentFullUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`;
      const nextUrl = buildUpdatedSearchUrl(
        window.location.pathname,
        window.location.search,
        window.location.hash,
        key,
        safeNext,
        defaultValue
      );
      if (nextUrl === currentFullUrl) return;
      window.history.replaceState(window.history.state, '', nextUrl);
      window.dispatchEvent(new Event(URL_CHANGE_EVENT));
    },
    [allowedValues, defaultValue, key]
  );

  return [value, setValue];
}
