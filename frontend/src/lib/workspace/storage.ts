import { currentGuest, endGuest, FIRST_GUEST, guestOfKey, guestPrefix } from './guest-identity.ts';
import { readScopeJson, readScopeRaw, removeScopeKey, writeScopeRaw } from './scope-storage.ts';
import { moveGuestKeys } from './shared-pc-transfer.ts';
import { readClientUserCookie, type StoredDocumentRecord } from './types.ts';

export const WORKSPACE_KEYS = {
  documents: 'documents_v1',
  applications: 'applications_v1',
  applicationsDeleting: 'applications_deleting_v1',
  applicationsDeleteHeld: 'applications_delete_held_v1',
  activeDraft: 'active_draft_v1',
  /** Shared by all CVs before versions were kept per document; read-only now. */
  versions: 'versions_v1',
  /** One key per document, see `documentScopedKey`. */
  documentVersions: 'document_versions_v1',
  documentTargetJd: 'document_target_jd_v1',
  coverLetterDraft: 'cover_letter_draft_v1',
  /** One key per letter: unsent texts of it, each with its own `id` and `createdAt`. */
  letterUnsent: 'cover_letter_unsent_v1',
  /** One key per letter: the job post its draft is written for, see `letter-job-post.ts`. */
  letterJobPost: 'cover_letter_job_post_v1',
  aiSettings: 'ai_settings_v1',
  aiChatHistory: 'ai_chat_history_v1',
  /** One key per CV: the question to the AI that is not sent or came back, see `chat-draft-store.ts`. */
  chatQuestion: 'ai_chat_question_v1',
  documentMoves: 'document_moves_v1',
} as const;

export const LEGACY_WORKSPACE_KEYS = [
  'ezcv_documents_v1',
  'ezcv_applications_v1',
  'ezcv_active_draft_v1',
  'ezcv_versions_v1',
  'ezcv_cover_letter_draft_v1',
  'ezcv_ai_settings_v1',
] as const;

export const GUEST_MARKER_KEY = 'ezcv_guest_marker';
/** What the person who signs in chose for the guest's work, see `guest-handover.ts`. */
export const GUEST_CHOICE_KEY = 'ezcv_guest_choice';
export const LOCAL_MIGRATED_KEY = 'ezcv_local_migrated_v1';
export const SHARED_PC_MODE_KEY = 'ezcv_shared_pc_mode';
/** What the mascot remembers about whoever uses this browser, see `lib/mascot/memory.ts`. */
export const MASCOT_KEY = 'ezcv_mascot_v1';

export const USER_PREFIX = 'ezcv_user:';

export interface WorkspaceScope {
  kind: 'user' | 'guest';
  prefix: string;
  storage: Storage | null;
}

/** Whose data was cleared. An account that is signed out keeps its own when a guest's goes. */
export type ClearedWork = 'guest' | 'everyone';

export interface ClearOptions {
  /**
   * Another tab has cleared this browser, and this one only its own part: whoever came after that
   * may have begun already.
   */
  isElsewhere?: boolean;
}

type CleanupHook = (whose: ClearedWork, options: ClearOptions) => void;
const cleanupHooks = new Set<CleanupHook>();
const sessionEndHooks = new Set<CleanupHook>();

/**
 * Runs `fn` when this browser is cleared. With `whenSessionEnds` also when the session ran out:
 * for what is in memory and must not wait for the next person, but not for unsaved work.
 */
export function registerWorkspaceCleanupHook(
  fn: CleanupHook,
  { whenSessionEnds = false }: { whenSessionEnds?: boolean } = {}
): () => void {
  cleanupHooks.add(fn);
  if (whenSessionEnds) sessionEndHooks.add(fn);
  return () => {
    cleanupHooks.delete(fn);
    sessionEndHooks.delete(fn);
  };
}

export const runSessionEndHooks = () => runHooks(sessionEndHooks, 'everyone');

function runHooks(hooks: ReadonlySet<CleanupHook>, whose: ClearedWork, options: ClearOptions = {}): void {
  for (const fn of hooks) {
    try {
      fn(whose, options);
    } catch {
      // Ignore cleanup hook errors
    }
  }
}

function listStorageKeys(storage: Storage | undefined | null): string[] {
  if (!storage) return [];
  const keys: string[] = [];
  for (let i = 0; i < storage.length; i++) {
    const k = storage.key(i);
    if (k !== null) keys.push(k);
  }
  return keys;
}

export function isSharedPcMode(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.sessionStorage.getItem(SHARED_PC_MODE_KEY) === '1';
  } catch {
    return false;
  }
}

/** The next person is greeted. After another tab did this, they may have been already: theirs stays. */
function forgetMascot(isElsewhere: boolean): void {
  if (!isElsewhere) removeKeys('localStorage', (key) => key === MASCOT_KEY);
  removeKeys('sessionStorage', (key) => key === MASCOT_KEY);
}

function moveMascot(from: Storage, to: Storage): void {
  const value = from.getItem(MASCOT_KEY);
  if (value === null) return;
  from.removeItem(MASCOT_KEY);
  try {
    to.setItem(MASCOT_KEY, value);
  } catch {
    // Full: then it greets again.
  }
}

/**
 * Switches shared-computer mode and moves the guest's data to the storage that mode uses.
 * Returns false when the browser could not store it; the mode and the data are then unchanged.
 */
export function setSharedPcMode(enabled: boolean): boolean {
  if (typeof window === 'undefined') return false;
  if (isSharedPcMode() === enabled) return true;
  try {
    const { localStorage: local, sessionStorage: session } = window;
    const guest = currentGuest();
    const prefix = guestPrefix(guest);
    if (!enabled) {
      const moved = moveGuestKeys(session, local, prefix, () => session.removeItem(SHARED_PC_MODE_KEY));
      if (moved) moveMascot(session, local);
      return moved;
    }
    const moved = moveGuestKeys(local, session, prefix, () => session.setItem(SHARED_PC_MODE_KEY, '1'));
    if (moved) moveMascot(local, session);
    if (moved && guest === FIRST_GUEST) {
      for (const legacyKey of LEGACY_WORKSPACE_KEYS) local.removeItem(legacyKey);
    }
    return moved;
  } catch {
    // Storage is blocked
    return isSharedPcMode() === enabled;
  }
}

export function getWorkspaceScope(): WorkspaceScope {
  if (typeof window === 'undefined') {
    return { kind: 'guest', prefix: guestPrefix(currentGuest()), storage: null };
  }
  const user = readClientUserCookie();
  return user && !user.isAnonymous && user.id ? getAccountScope(user) : getGuestScope();
}

/** An account's part, whoever is here now. */
export function getAccountScope({ id, rememberMe }: { id: string; rememberMe?: boolean }): WorkspaceScope {
  return {
    kind: 'user',
    prefix: `${USER_PREFIX}${id}:`,
    storage: rememberMe ? window.localStorage : window.sessionStorage,
  };
}

/** The part of this browser's guest, whoever is here now. */
export function getGuestScope(): WorkspaceScope {
  return {
    kind: 'guest',
    prefix: guestPrefix(currentGuest()),
    storage: isSharedPcMode() ? window.sessionStorage : window.localStorage,
  };
}

export function readScopedRaw(baseKey: string): string | null {
  return readScopeRaw(getWorkspaceScope(), baseKey);
}

/** Returns false when the browser could not store the value (full or blocked storage). */
export function writeScopedRaw(baseKey: string, raw: string): boolean {
  return writeScopeRaw(getWorkspaceScope(), baseKey, raw);
}

export function readScopedJson<T>(baseKey: string, fallback: T): T {
  return readScopeJson(getWorkspaceScope(), baseKey, fallback);
}

export function writeScopedJson<T>(baseKey: string, value: T): boolean {
  return writeScopedRaw(baseKey, JSON.stringify(value));
}

/** In place of the id, for what is kept of a CV that is not a document yet. */
export const UNSAVED_DOCUMENT_KEY = 'unsaved';

/** Key for data that belongs to one document; use it with the scoped read and write functions. */
export function documentScopedKey(baseKey: string, documentId: string): string {
  return `${baseKey}:${documentId}`;
}

/** Of one CV. */
export const MAX_VERSION_SNAPSHOTS = 30;

type Dated = { id: string; createdAt?: string };
/** Some lists hold ids only. */
type Entry = Dated | string;
const idOf = (entry: Entry) => (typeof entry === 'string' ? entry : entry.id);

function parseList(raw: string): Entry[] | null {
  try {
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as Entry[]) : null;
  } catch {
    return null;
  }
}

/** Two lists of the same kind. Of dated entries only the newest stay, newest first. */
export function joinLists(fromRaw: string, toRaw: string): string {
  const from = parseList(fromRaw);
  const to = parseList(toRaw);
  if (!from) return toRaw;
  if (!to) return fromRaw;
  const ids = new Set(from.map(idOf));
  const all = [...from, ...to.filter((entry) => !ids.has(idOf(entry)))];
  const time = (entry: Entry) => (typeof entry === 'string' ? 0 : Date.parse(entry.createdAt ?? '') || 0);
  if (!all.some(time)) return JSON.stringify(all);
  return JSON.stringify(all.sort((a, b) => time(b) - time(a)).slice(0, MAX_VERSION_SNAPSHOTS));
}

/**
 * A document got another id (first save, guest import): what `scope` keeps for it follows.
 * Where both ids hold data, versions and chats are joined; of the job description and the question
 * that came back, the one of the id that is moved wins: an open editor kept writing there. `serverUpdatedAt` is the server version
 * the document became.
 */
export function moveDocumentScopedData(
  fromId: string,
  toId: string,
  serverUpdatedAt?: string | null,
  scope: WorkspaceScope = getWorkspaceScope()
): void {
  if (fromId === toId) return;
  const { documentVersions, documentTargetJd, letterUnsent, letterJobPost, chatQuestion } = WORKSPACE_KEYS;
  for (const baseKey of [documentVersions, documentTargetJd, letterUnsent, letterJobPost, chatQuestion]) {
    const from = documentScopedKey(baseKey, fromId);
    const to = documentScopedKey(baseKey, toId);
    const raw = readScopeRaw(scope, from);
    if (raw === null) continue;
    const present = readScopeRaw(scope, to);
    const isList = baseKey === documentVersions || baseKey === letterUnsent;
    const next = present !== null && isList ? joinLists(raw, present) : raw;
    // Remove first: a nearly full storage has no room for both copies.
    removeScopeKey(scope, from);
    if (!writeScopeRaw(scope, to, next)) writeScopeRaw(scope, from, raw);
  }

  const chats = readScopeJson<Record<string, unknown> | null>(scope, WORKSPACE_KEYS.aiChatHistory, null);
  if (chats && fromId in chats) {
    const { [fromId]: chat, ...rest } = chats;
    const present = rest[toId];
    let joined = chat;
    if (Array.isArray(chat) && Array.isArray(present)) {
      const ids = new Set((chat as Dated[]).map((m) => m.id));
      joined = [...(present as Dated[]).filter((m) => !ids.has(m.id)), ...(chat as Dated[])];
    }
    writeScopeRaw(scope, WORKSPACE_KEYS.aiChatHistory, JSON.stringify({ ...rest, [toId]: joined }));
  }

  const draft = readScopeJson<{ id?: string } | null>(scope, WORKSPACE_KEYS.activeDraft, null);
  if (draft?.id === fromId) {
    const moved = { ...draft, id: toId, ...(serverUpdatedAt ? { serverUpdatedAt } : {}) };
    writeScopeRaw(scope, WORKSPACE_KEYS.activeDraft, JSON.stringify(moved));
  }
}

export function isGuestOwnedDocument(
  doc: Pick<StoredDocumentRecord, 'ownerUsername'>
): boolean {
  if (!doc.ownerUsername) return true;
  return doc.ownerUsername === 'guest' || doc.ownerUsername.startsWith('guest-');
}

export function purgeLegacySharedKeys(): void {
  if (typeof window === 'undefined') return;
  for (const storage of [window.localStorage, window.sessionStorage]) {
    if (!storage) continue;
    for (const key of LEGACY_WORKSPACE_KEYS) {
      try {
        storage.removeItem(key);
      } catch {
        // Ignore storage errors
      }
    }
  }
}

/** Removes the keys that `isGone` names. */
function removeKeys(name: 'localStorage' | 'sessionStorage', isGone: (key: string) => boolean): void {
  try {
    const storage = window[name];
    for (const key of listStorageKeys(storage)) if (isGone(key)) storage.removeItem(key);
  } catch {
    // Blocked storage.
  }
}

/** Forgets what is noted about a guest whose work has ended; the next one begins without it. */
export function closeGuest(guest: number): void {
  const notes = [GUEST_MARKER_KEY, GUEST_CHOICE_KEY, LOCAL_MIGRATED_KEY, SHARED_PC_MODE_KEY];
  for (const name of ['localStorage', 'sessionStorage'] as const) removeKeys(name, (key) => notes.includes(key));
  if (guest === FIRST_GUEST) purgeLegacySharedKeys();
  endGuest(guest);
}

/** The guest's work ends. Where another tab did that, whoever is the guest by now goes on. */
export function clearGuestWorkspaceClientData({ isElsewhere = false }: ClearOptions = {}): void {
  if (typeof window !== 'undefined' && !isElsewhere) {
    const guest = currentGuest();
    for (const name of ['localStorage', 'sessionStorage'] as const) {
      removeKeys(name, (key) => guestOfKey(key) === guest);
    }
    closeGuest(guest);
  }
  if (typeof window !== 'undefined') forgetMascot(isElsewhere);
  const activeUser = readClientUserCookie();
  if (!activeUser || activeUser.isAnonymous) runHooks(cleanupHooks, 'guest', { isElsewhere });
}

export function clearAllWorkspaceClientData({ isElsewhere = false }: ClearOptions = {}): void {
  if (typeof window !== 'undefined') {
    const guest = currentGuest();
    const isGuests = (key: string) => {
      const whose = guestOfKey(key);
      return whose !== null && !(isElsewhere && whose >= guest);
    };
    // What an editor of this tab wrote again meanwhile goes; whoever is here now keeps theirs.
    const here = isElsewhere ? getWorkspaceScope().prefix : null;
    removeKeys('localStorage', (key) => isGuests(key) || (key.startsWith(USER_PREFIX) && !(here && key.startsWith(here))));
    removeKeys('sessionStorage', (key) => isGuests(key) || key.startsWith(USER_PREFIX));
    if (!isElsewhere) {
      closeGuest(guest);
      purgeLegacySharedKeys();
    }
    forgetMascot(isElsewhere);
  }
  runHooks(cleanupHooks, 'everyone', { isElsewhere });
}
