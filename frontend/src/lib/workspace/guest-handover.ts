/**
 * @file guest-handover.ts
 * @description What happens to a guest's work in this browser when they get an account. The
 * sign-in and sign-up forms write down what the person chose; once they are signed in, the work
 * that never reached the server moves into the account's part, or all of it is deleted. Without
 * a choice it is left where it is: it may be somebody else's.
 */

import type { JobApplication } from '@/contracts/job-tracker.contract';
import { movesScopeOf } from './document-moves';
import { currentGuest, endGuest, FIRST_GUEST, guestOfKey, guestPrefix } from './guest-identity';
import { readHandover, writeHandover, type Handover } from './handover-note';
import { getLocalDocuments, LEGACY_DOCS_KEY, saveLocalDocuments } from './local-documents';
import { draftAsEdit, type StoredDraft } from './local-edits';
import { isOnlyHereFor } from './new-documents';
import { listScopeKeys, readScopeJson, readScopeRaw, removeScopeKey, writeScopeRaw } from './scope-storage';
import { isSampleApplication } from './seed-data';
import {
  closeGuest,
  getGuestScope,
  getWorkspaceScope,
  GUEST_CHOICE_KEY,
  joinLists,
  moveDocumentScopedData,
  registerWorkspaceCleanupHook,
  UNSAVED_DOCUMENT_KEY,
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
  /** Whose work it is, by the number in this browser. */
  guest: number;
  /** `null` when nobody was asked. */
  kept: boolean | null;
  /** The guest's id on the server, if they had a session. */
  guestId: string | null;
  /** When the sign-in started. */
  at: number;
}

/** Only what the storage did not take (full). It is followed on this very page. */
let unstored: GuestChoice | null = null;

/** Call it right before signing in or up; `null` when there was nothing to ask about. */
export function noteGuestChoice(kept: boolean | null): void {
  forgetGuestChoice();
  const user = readClientUserCookie();
  const guestId = user?.isAnonymous ? user.id : null;
  const choice: GuestChoice = { guest: currentGuest(), kept, guestId, at: Date.now() };
  writeLocalJson(GUEST_CHOICE_KEY, choice);
  if (!readChoice()) unstored = choice;
}

const readChoice = () => unstored ?? readLocalJson<GuestChoice | null>(GUEST_CHOICE_KEY, null);

/** Nobody was signed in after all, or it was followed. */
export function forgetGuestChoice(): void {
  unstored = null;
  try {
    window.localStorage.removeItem(GUEST_CHOICE_KEY);
  } catch {
    // Blocked storage: then nothing was written down either.
  }
}

type Scopes = { from: WorkspaceScope; to: WorkspaceScope };

/** Writes a value into the account and takes the guest's away, first only where that makes room. */
function put({ from, to }: Scopes, key: string, raw: string, target = key): boolean {
  const source = readScopeRaw(from, key);
  if (!writeScopeRaw(to, target, raw)) {
    if (from.storage !== to.storage) return false;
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

const isUnsent = (draft: CvDraft | null): draft is CvDraft => Boolean(draft?.content) && draft?.unsent !== false;

/**
 * There is one draft of a CV per person: where the account has its own, the guest's becomes an
 * unsent edit of its document, or a document of its own.
 */
function withDraft({ from }: Scopes, docs: StoredDocumentRecord[], draft: CvDraft): StoredDocumentRecord[] {
  const doc = docs.find((item) => item.id === draft.id);
  const { serverUpdatedAt = null } = draft;
  const isNew = !doc && serverUpdatedAt === null;
  // Every CV that is not a document starts with the same id.
  const id = isNew || !draft.id ? crypto.randomUUID() : draft.id;
  const next = draftAsEdit(id, doc, { ...draft, serverUpdatedAt });
  if (isNew) {
    moveDocumentScopedData(UNSAVED_DOCUMENT_KEY, id, null, from);
    // Its chat.
    if (draft.id) moveDocumentScopedData(draft.id, id, null, from);
  }
  const record = isNew ? { ...next, localEdit: { serverUpdatedAt, create: { key: crypto.randomUUID() } } } : next;
  return [record, ...docs.filter((item) => item !== doc)];
}

function moveDocuments(scopes: Scopes, guestId: string | null): boolean {
  const { from, to } = scopes;
  const { activeDraft, documents } = WORKSPACE_KEYS;
  let moved = unsentDocuments(from, guestId);
  // What the server gives the account goes first: the rest, and the note about it, need the room.
  saveLocalDocuments(moved, from);

  const draft = readScopeJson<CvDraft | null>(from, activeDraft, null);
  if (isUnsent(draft)) {
    if (isUnsent(readScopeJson<CvDraft | null>(to, activeDraft, null))) moved = withDraft(scopes, moved, draft);
    else if (!put(scopes, activeDraft, JSON.stringify(draft))) return false;
  }
  // With their keys: when the rest does not fit, the next visit sends the same documents again.
  if (saveLocalDocuments(moved, from)) removeScopeKey(from, activeDraft);
  if (moved.length === 0) return true;
  const theirs = getLocalDocuments(to);
  const edited = new Set(theirs.filter((doc) => doc.localEdit).map((doc) => doc.id));
  const added = moved.filter((doc) => !edited.has(doc.id));
  const ids = new Set(added.map((doc) => doc.id));
  const all = [...added, ...theirs.filter((doc) => !ids.has(doc.id))];
  return put(scopes, documents, JSON.stringify(all));
}

function readApplications(scope: WorkspaceScope): JobApplication[] {
  const items = readScopeJson<unknown>(scope, WORKSPACE_KEYS.applications, []);
  return Array.isArray(items) ? (items as JobApplication[]) : [];
}

/** The applications the server does not give the account by itself, as new ones. */
function unsentApplications(from: WorkspaceScope, guestId: string | null): JobApplication[] {
  return readApplications(from).flatMap((item) => {
    const { userId, ...own } = item as JobApplication & { userId?: string };
    // Those of a guest whose session is over are only here now.
    const isSent = userId !== undefined && userId === guestId;
    return isSent || isSampleApplication(item) ? [] : [own];
  });
}

function moveApplications(scopes: Scopes, guestId: string | null): boolean {
  const own = unsentApplications(scopes.from, guestId);
  if (own.length === 0) return true;
  const ids = new Set(own.map((item) => item.id));
  const theirs = readApplications(scopes.to).filter((item) => !ids.has(item.id));
  return put(scopes, WORKSPACE_KEYS.applications, JSON.stringify([...own, ...theirs]));
}

/** What moves into an account from this browser; `guestId` is the guest the server knows. */
export function getGuestWork(guestId: string | null) {
  const from = getGuestScope();
  const documents = unsentDocuments(from, guestId);
  const draft = readScopeJson<CvDraft | null>(from, WORKSPACE_KEYS.activeDraft, null);
  const isOfDocument = documents.some((doc) => doc.id === draft?.id) || Boolean(guestId && draft?.serverUpdatedAt);
  return {
    newDocuments: documents.filter((doc) => doc.localEdit?.create),
    hasNewCvDraft: isUnsent(draft) && !isOfDocument,
    applications: unsentApplications(from, guestId),
  };
}

/** Chats per CV; of a CV both have, one after the other. A message both have is the account's. */
function joinChats(mineRaw: string, theirsRaw: string): string {
  try {
    const joined = JSON.parse(theirsRaw) as Record<string, unknown>;
    for (const [id, chat] of Object.entries(JSON.parse(mineRaw) as Record<string, unknown>)) {
      const theirs = joined[id];
      if (!Array.isArray(theirs) || !Array.isArray(chat)) {
        joined[id] = theirs ?? chat;
        continue;
      }
      const ids = new Set((theirs as Array<{ id: string }>).map((message) => message.id));
      joined[id] = [...theirs, ...(chat as Array<{ id: string }>).filter((message) => !ids.has(message.id))];
    }
    return JSON.stringify(joined);
  } catch {
    return theirsRaw;
  }
}

/** Two questions to the AI that have no answer: the person deletes what is not wanted. */
function joinQuestions(mineRaw: string, theirsRaw: string): string {
  try {
    const [theirs, mine] = [theirsRaw, mineRaw].map((raw) => JSON.parse(raw) as { text: string; files: string[]; isTyped?: boolean });
    const text = theirs.text === mine.text ? mine.text : [theirs.text, mine.text].filter(Boolean).join('\n\n');
    const files = [...new Set([...theirs.files, ...mine.files])];
    return JSON.stringify({ text, files, isTyped: theirs.isTyped && mine.isTyped });
  } catch {
    return theirsRaw;
  }
}

/** Versions, job descriptions, chats, letters and everything else kept under a key of its own. */
function moveKey(scopes: Scopes, key: string): boolean {
  const mine = readScopeRaw(scopes.from, key);
  if (mine === null) return true;
  const theirs = readScopeRaw(scopes.to, key);
  if (theirs === null) return put(scopes, key, mine);
  if (key === WORKSPACE_KEYS.aiChatHistory) return put(scopes, key, joinChats(mine, theirs));
  const { documentTargetJd, letterJobPost } = WORKSPACE_KEYS;
  if ([documentTargetJd, letterJobPost].some((name) => key.startsWith(`${name}:`))) {
    // Plain texts of the person; the one that is not wanted is easy to delete.
    return put(scopes, key, mine === theirs ? mine : `${theirs}\n\n${mine}`);
  }
  if (key.startsWith(`${WORKSPACE_KEYS.chatQuestion}:`)) return put(scopes, key, joinQuestions(mine, theirs));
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

/** `false` when the browser had no room for all of it; the rest stays where it is then. */
function moveWork(from: WorkspaceScope, guestId: string | null): boolean {
  const scopes = { from, to: getWorkspaceScope() };
  const isMoved = [moveDocuments(scopes, guestId), moveApplications(scopes, guestId)];
  for (const key of listScopeKeys(scopes.from)) {
    if (NOT_BY_KEY.includes(key)) continue;
    const isMoves = key === WORKSPACE_KEYS.documentMoves;
    isMoved.push(moveKey(isMoves ? { from: scopes.from, to: movesScopeOf(scopes.to) } : scopes, key));
  }
  return isMoved.every(Boolean);
}

/** Tells the other tabs, whose editors may still hold the guest's work. */
function announce({ guest, kept, guestId }: GuestChoice, user: ClientUserCookie): Handover {
  const known = readHandover(guest);
  if (known) return known;
  const waiting = kept ? unsentDocuments(getGuestScope(), guestId).filter((doc) => doc.localEdit?.create) : [];
  const handover: Handover = {
    guest,
    kept: Boolean(kept),
    account: { id: user.id, rememberMe: Boolean(user.rememberMe) },
    guestId,
    waiting: waiting.map((doc) => doc.id),
    at: Date.now(),
  };
  writeHandover(handover);
  return handover;
}

interface GuestPart {
  guest: number;
  scope: WorkspaceScope;
}

/** What this tab can reach of any guest's work: the browser's, and its own on a shared computer. */
function guestParts(): GuestPart[] {
  const now = getGuestScope();
  const parts = new Map([[`${now.storage === window.localStorage}${now.prefix}`, { guest: currentGuest(), scope: now }]]);
  for (const storage of [window.localStorage, window.sessionStorage]) {
    for (let index = 0; index < storage.length; index++) {
      const key = storage.key(index) ?? '';
      const guest = key === LEGACY_DOCS_KEY ? FIRST_GUEST : guestOfKey(key);
      if (guest === null) continue;
      const prefix = guestPrefix(guest);
      parts.set(`${storage === window.localStorage}${prefix}`, { guest, scope: { kind: 'guest', prefix, storage } });
    }
  }
  return [...parts.values()];
}

/** Work that has ended goes to the account it was kept for, or away. `false` when it has to wait. */
function settlePart({ guest, scope }: GuestPart, note: Handover | null, user: ClientUserCookie | null): boolean {
  if (!note && guest >= currentGuest()) return true;
  if (note?.kept && (note.account.id !== user?.id || !moveWork(scope, note.guestId))) return false;
  for (const key of listScopeKeys(scope)) removeScopeKey(scope, key);
  return true;
}

/**
 * Follows what was chosen for a guest's work. Call it before drafts are read, whenever an account
 * may have signed in, in this tab or another.
 */
export function settleGuestWork(): void {
  if (typeof window === 'undefined') return;
  const cookie = readClientUserCookie();
  const user = cookie && !cookie.isAnonymous ? cookie : null;
  const choice = user && readChoice();
  // Before anything moves, so that nothing is written behind it.
  const made = user && choice && choice.kept !== null ? announce(choice, user) : null;
  let parts: GuestPart[] = [];
  try {
    parts = guestParts();
  } catch {
    // Blocked storage.
  }
  const waiting = parts.filter(
    (part) => !settlePart(part, readHandover(part.guest) ?? (made?.guest === part.guest ? made : null), user),
  );
  const isWaiting = (guest: number) => waiting.some((part) => part.guest === guest);
  if (user) forgetGuestChoice();
  if (made && !readHandover(made.guest)) {
    writeHandover(made);
    // Without a note nobody would know who the rest is for, here or in another tab: it stays the
    // guest's, and what is here is tried again.
    if (made.kept && !readHandover(made.guest)) {
      if (isWaiting(made.guest)) unstored = choice;
      return;
    }
  }
  const now = currentGuest();
  if (made?.guest !== now && !readHandover(now)) return;
  if (isWaiting(now)) endGuest(now);
  else closeGuest(now);
}

// What this tab has of a guest whose work ended in another one.
registerWorkspaceCleanupHook((whose) => {
  if (whose === 'guest') settleGuestWork();
});
