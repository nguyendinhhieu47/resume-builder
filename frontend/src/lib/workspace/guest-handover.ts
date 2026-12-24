/**
 * @file guest-handover.ts
 * @description What happens to a guest's work in this browser when they get an account. The
 * sign-in and sign-up forms write down what the person chose; once they are signed in, the work
 * that never reached the server moves into the account's part, or all of it is deleted. Without
 * a choice it is left where it is: it may be somebody else's.
 */

import type { JobApplication } from '@/contracts/job-tracker.contract';
import { MOVES_KEY, movesScopeOf } from './document-moves';
import { readHandover, writeHandover, type Handover } from './handover-note';
import { getLocalDocuments, saveLocalDocuments } from './local-documents';
import { applyUnsentPatch, type StoredDraft } from './local-edits';
import { isOnlyHereFor } from './new-documents';
import { listScopeKeys, readScopeJson, readScopeRaw, removeScopeKey, writeScopeRaw } from './scope-storage';
import { isSampleApplication } from './seed-data';
import {
  clearGuestWorkspaceClientData,
  getGuestScope,
  getWorkspaceScope,
  GUEST_CHOICE_KEY,
  joinLists,
  isSharedPcMode,
  WORKSPACE_KEYS,
  type WorkspaceScope,
} from './storage';
import {
  readClientUserCookie,
  readLocalJson,
  writeLocalJson,
  type ClientUserCookie,
  type StoredDocumentRecord,
} from './types';

interface GuestChoice {
  /** Of the note for the other tabs, the same one however often the work is tried to move. */
  id: string;
  /** `null` when nobody was asked. */
  kept: boolean | null;
  /** The guest's id on the server, if they had a session. */
  guestId: string | null;
}

/** Call it right before signing in or up; `null` when there was nothing to ask about. */
export function noteGuestChoice(kept: boolean | null): void {
  const user = readClientUserCookie();
  const guestId = user?.isAnonymous ? user.id : null;
  writeLocalJson<GuestChoice>(GUEST_CHOICE_KEY, { id: crypto.randomUUID(), kept, guestId });
}

/** Nobody was signed in after all. */
export function forgetGuestChoice(): void {
  try {
    window.localStorage.removeItem(GUEST_CHOICE_KEY);
  } catch {
    // Blocked storage: then nothing was written down either.
  }
}

type Scopes = { from: WorkspaceScope; to: WorkspaceScope };

/** Writes a value into the account and takes the guest's away; a full browser may need its room. */
function put({ from, to }: Scopes, key: string, raw: string, target = key): boolean {
  const source = readScopeRaw(from, key);
  if (!writeScopeRaw(to, target, raw)) {
    removeScopeKey(from, key);
    if (!writeScopeRaw(to, target, raw)) {
      if (source !== null) writeScopeRaw(from, key, source);
      return false;
    }
  }
  removeScopeKey(from, key);
  return true;
}

type CvDraft = StoredDraft & Pick<StoredDocumentRecord, 'title' | 'templateId' | 'designConfig' | 'content'> & {
  serverUpdatedAt?: string | null;
};

/** The documents the server does not have, as they are in the account from now on. */
function unsentDocuments(from: WorkspaceScope, guestId: string | null): StoredDocumentRecord[] {
  const guest = guestId ? { id: guestId, isAnonymous: true } : null;
  return getLocalDocuments(from).flatMap((doc) => {
    if (!doc.content) return [];
    if (!isOnlyHereFor(doc, guest)) return doc.localEdit ? [doc] : [];
    const { userId: _guest, ...own } = doc;
    void _guest;
    const create = doc.localEdit?.create ?? { key: crypto.randomUUID() };
    return [{ ...own, localEdit: { serverUpdatedAt: null, create } }];
  });
}

/** There is one draft of a CV per person: where the account has its own, the guest's is saved as an edit. */
function draftAsEdit(docs: StoredDocumentRecord[], draft: CvDraft): StoredDocumentRecord[] {
  const id = draft.id ?? crypto.randomUUID();
  const doc = docs.find((item) => item.id === id);
  const { title, templateId, designConfig, content, serverUpdatedAt = null } = draft;
  const next = applyUnsentPatch(id, doc, { title, templateId, designConfig, content, expectedUpdatedAt: serverUpdatedAt });
  if (!next) return docs;
  const isNew = !doc && serverUpdatedAt === null;
  const record = isNew ? { ...next, localEdit: { serverUpdatedAt, create: { key: crypto.randomUUID() } } } : next;
  return [record, ...docs.filter((item) => item !== doc)];
}

function moveDocuments(scopes: Scopes, guestId: string | null): boolean {
  const { from, to } = scopes;
  const { activeDraft, documents } = WORKSPACE_KEYS;
  let moved = unsentDocuments(from, guestId);

  const draft = readScopeJson<CvDraft | null>(from, activeDraft, null);
  if (draft?.content && draft.unsent !== false) {
    const theirs = readScopeJson<CvDraft | null>(to, activeDraft, null);
    if (theirs?.content && theirs.unsent !== false) moved = draftAsEdit(moved, draft);
    else if (!put(scopes, activeDraft, JSON.stringify(draft))) return false;
  }
  if (moved.length === 0) return true;
  const theirs = getLocalDocuments(to);
  const edited = new Set(theirs.filter((doc) => doc.localEdit).map((doc) => doc.id));
  const added = moved.filter((doc) => !edited.has(doc.id));
  const ids = new Set(added.map((doc) => doc.id));
  const all = [...added, ...theirs.filter((doc) => !ids.has(doc.id))];
  return saveLocalDocuments(all, to) || put(scopes, documents, JSON.stringify(all));
}

function moveApplications(scopes: Scopes): boolean {
  const key = WORKSPACE_KEYS.applications;
  const read = (scope: WorkspaceScope) => {
    const items = readScopeJson<unknown>(scope, key, []);
    return Array.isArray(items) ? (items as JobApplication[]) : [];
  };
  const own = read(scopes.from).filter((item) => !('userId' in item) && !isSampleApplication(item));
  if (own.length === 0) return true;
  const ids = new Set(own.map((item) => item.id));
  return put(scopes, key, JSON.stringify([...own, ...read(scopes.to).filter((item) => !ids.has(item.id))]));
}

/** Versions, job descriptions, chats, letters and everything else kept under a key of its own. */
function moveKey(scopes: Scopes, key: string): boolean {
  const mine = readScopeRaw(scopes.from, key);
  if (mine === null) return true;
  const theirs = readScopeRaw(scopes.to, key);
  if (theirs === null) return put(scopes, key, mine);
  if (key === WORKSPACE_KEYS.aiChatHistory) {
    const chats = (scope: WorkspaceScope) => readScopeJson<Record<string, unknown>>(scope, key, {});
    return put(scopes, key, JSON.stringify({ ...chats(scopes.from), ...chats(scopes.to) }));
  }
  if (key === WORKSPACE_KEYS.coverLetterDraft) {
    // Both have an unsaved new letter: each has its own key today.
    const id = readScopeJson<{ id?: string } | null>(scopes.from, key, null)?.id ?? crypto.randomUUID();
    return put(scopes, key, mine, `${key}:new:${id}`);
  }
  const isUnsentLetter =
    key.startsWith(`${WORKSPACE_KEYS.coverLetterDraft}:`) &&
    readScopeJson<{ pending?: boolean } | null>(scopes.to, key, null)?.pending === false;
  return put(scopes, key, isUnsentLetter ? mine : joinLists(mine, theirs));
}

/** Without what the account has of its own, or gets from the server. */
const NOT_BY_KEY: readonly string[] = [
  WORKSPACE_KEYS.documents,
  WORKSPACE_KEYS.applications,
  WORKSPACE_KEYS.activeDraft,
  WORKSPACE_KEYS.aiSettings,
];

/** `false` when the browser had no room for all of it; the rest is still the guest's then. */
function moveWork(guestId: string | null): boolean {
  const scopes = { from: getGuestScope(), to: getWorkspaceScope() };
  const isMoved = [moveDocuments(scopes, guestId), moveApplications(scopes)];
  for (const key of listScopeKeys(scopes.from)) {
    if (NOT_BY_KEY.includes(key)) continue;
    isMoved.push(moveKey(key === MOVES_KEY ? { from: scopes.from, to: movesScopeOf(scopes.to) } : scopes, key));
  }
  return isMoved.every(Boolean);
}

/** Tells the other tabs, whose editors may still hold the guest's work. */
function announce({ id, kept, guestId }: GuestChoice, user: ClientUserCookie): Handover {
  const known = readHandover();
  if (known?.id === id) return known;
  const waiting = kept ? unsentDocuments(getGuestScope(), guestId).filter((doc) => doc.localEdit?.create) : [];
  const handover: Handover = {
    id,
    kept,
    account: { id: user.id, rememberMe: Boolean(user.rememberMe) },
    guestId,
    waiting: waiting.map((doc) => doc.id),
    at: Date.now(),
  };
  writeHandover(handover);
  return handover;
}

/** In shared computer mode each tab has a guest's part of its own, and follows the same choice once. */
const TAB_KEY = 'ezcv_tab_handover';

function isSettledHere(handover: Handover): boolean {
  try {
    return !isSharedPcMode() || window.sessionStorage.getItem(TAB_KEY) === handover.id;
  } catch {
    return true;
  }
}

/** Call it when an account may have signed in, in this tab or another, before its drafts are read. */
export function settleGuestWork(): void {
  if (typeof window === 'undefined') return;
  const user = readClientUserCookie();
  if (!user || user.isAnonymous) return;
  const choice = readLocalJson<GuestChoice | null>(GUEST_CHOICE_KEY, null);
  // Before anything moves, so that nothing is written behind it.
  const handover = choice ? announce(choice, user) : readHandover();
  if (!handover || handover.account?.id !== user.id || handover.kept === null) return forgetGuestChoice();
  if (!choice && isSettledHere(handover)) return;
  // Tried again at the next visit when it did not fit.
  if (handover.kept && !moveWork(handover.guestId)) return;
  // The choice goes with it.
  clearGuestWorkspaceClientData();
  // The browser may have been full before.
  if (readHandover()?.id !== handover.id) writeHandover(handover);
  try {
    window.sessionStorage.setItem(TAB_KEY, handover.id);
  } catch {
    // Blocked storage: then there was nothing of a guest in it.
  }
}
