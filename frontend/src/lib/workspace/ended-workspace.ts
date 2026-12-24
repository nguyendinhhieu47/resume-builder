/**
 * What happens to the work kept in this browser when a session is over. Whoever signs out wants
 * nothing left here. Whoever is signed out, by a session that ran out, still has to find what
 * never reached the server.
 */

import type { AuthBroadcastEvent } from '../auth/client-session';
import {
  clearAllWorkspaceClientData,
  clearGuestWorkspaceClientData,
  runSessionEndHooks,
  type ClearOptions,
  USER_PREFIX,
  WORKSPACE_KEYS,
} from './storage.ts';

type Entry = Record<string, unknown> | null;

const isUnsentDocument = (entry: Entry) => Boolean(entry?.localEdit);
/** The server's own records carry the owner's id. */
const isOwnApplication = (entry: Entry) => Boolean(entry) && !('userId' in entry!);

/** What stays of a value: `null` for nothing. Only the kinds the server also has are looked into. */
function unsentPart(key: string, value: unknown): unknown {
  const { documents, applications, activeDraft, coverLetterDraft } = WORKSPACE_KEYS;
  const filter = (keep: (entry: Entry) => boolean) => {
    const kept = Array.isArray(value) ? value.filter(keep) : [];
    return kept.length > 0 ? kept : null;
  };
  if (key === documents) return filter(isUnsentDocument);
  if (key === applications) return filter(isOwnApplication);
  if (key === activeDraft) return (value as Entry)?.unsent === false ? null : value;
  const isLetterDraft = key === coverLetterDraft || key.startsWith(`${coverLetterDraft}:`);
  if (isLetterDraft) return (value as Entry)?.pending === false ? null : value;
  return value;
}

function clearSentWork(storage: Storage): void {
  const keys = Array.from({ length: storage.length }, (_, index) => storage.key(index) ?? '');
  for (const key of keys.filter((name) => name.startsWith(USER_PREFIX))) {
    const raw = storage.getItem(key);
    if (raw === null) continue;
    let value: unknown;
    try {
      value = JSON.parse(raw);
    } catch {
      // A job description is stored as it was typed.
      continue;
    }
    const kept = unsentPart(key.slice(key.indexOf(':', USER_PREFIX.length) + 1), value);
    if (kept === value) continue;
    if (kept === null) storage.removeItem(key);
    else storage.setItem(key, JSON.stringify(kept));
  }
}

/**
 * `expired`: the server ended the session. The others are the events of another tab, or of this
 * one (`isElsewhere` says which). Unsent work then stays under its author's own prefix, where only
 * they find it.
 */
export function clearWorkspaceFor(event: AuthBroadcastEvent | 'expired', options?: ClearOptions): void {
  if (event === 'logout') return clearAllWorkspaceClientData(options);
  if (event === 'guest-reset') return clearGuestWorkspaceClientData(options);
  if (typeof window === 'undefined') return;
  for (const name of ['localStorage', 'sessionStorage'] as const) {
    try {
      clearSentWork(window[name]);
    } catch {
      // Blocked storage.
    }
  }
  runSessionEndHooks();
}
