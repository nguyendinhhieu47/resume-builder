/**
 * @file local-documents.ts
 * @description This browser's copies of a person's documents, and which answer may change them.
 */

import { FIRST_GUEST, guestPrefix } from './guest-identity';
import { patchUnsentDraft, withUnsentEdit } from './local-edits';
import { readScopeCopies, writeScopeRaw } from './scope-storage';
import { writeWithSpareRoom } from './spare-room';
import {
  getWorkspaceScope,
  isGuestOwnedDocument,
  registerWorkspaceCleanupHook,
  WORKSPACE_KEYS,
  type WorkspaceScope,
} from './storage';
import type { StoredDocumentRecord, WorkspaceDocumentPatch } from './types';
import type { WorkOwner } from './work-owner';

export const LEGACY_DOCS_KEY = 'ezcv_documents_v1';

/** Counts clearings (sign-out), so that a late answer does not write a CV back. */
let cleared = 0;
registerWorkspaceCleanupHook(() => {
  cleared += 1;
});

export interface DocumentsHolder {
  /** Whether what the server answers still belongs in this person's part of the browser. */
  isCurrent: () => boolean;
  /** Where their unsent change can stay; null when their data was cleared or taken over. */
  scope: () => WorkspaceScope | null;
}

/** Call it when a request is made: by the answer, somebody else may be here. */
export function holdDocuments(owner: WorkOwner): DocumentsHolder {
  const clearedBefore = cleared;
  const prefix = getWorkspaceScope().prefix;
  return {
    isCurrent: () => cleared === clearedBefore && getWorkspaceScope().prefix === prefix,
    scope: () => {
      const isTakenOver = owner.isGuest && owner.access() !== 'open';
      return cleared === clearedBefore && !isTakenOver ? owner.scope() : null;
    },
  };
}

/** Per document, the number of the last content save that started; answers can overtake. */
const lastContentSave = new Map<string, number>();
let contentSaves = 0;

/** Counts a save of the content. The returned function tells whether it is still the last one. */
export function startContentSave(id: string): () => boolean {
  const number = ++contentSaves;
  lastContentSave.set(id, number);
  return () => lastContentSave.get(id) === number;
}

/** Adds the first guest's documents of an old version, taken away only when they are stored anew. */
function takeOverLegacy(docs: StoredDocumentRecord[], scope: WorkspaceScope): StoredDocumentRecord[] {
  try {
    const raw = window.localStorage.getItem(LEGACY_DOCS_KEY);
    const legacy = raw ? (JSON.parse(raw) as unknown) : null;
    if (!Array.isArray(legacy)) return docs;
    const known = new Set(docs.map((doc) => doc.id));
    const added = (legacy as StoredDocumentRecord[]).filter((doc) => isGuestOwnedDocument(doc) && !known.has(doc.id));
    const merged = [...docs, ...added];
    if (added.length === 0 || saveLocalDocuments(merged, scope)) window.localStorage.removeItem(LEGACY_DOCS_KEY);
    return merged;
  } catch {
    // Blocked storage, or not a list.
    return docs;
  }
}

function parseDocuments({ raw }: { raw: string }): StoredDocumentRecord[] {
  try {
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as StoredDocumentRecord[]) : [];
  } catch {
    return [];
  }
}

/** How long the trash keeps a document: the server deletes its own after the same time. */
const TRASH_DAYS = 30;

function isInTrashTooLong({ deletedAt }: StoredDocumentRecord): boolean {
  return Boolean(deletedAt) && Date.now() - Date.parse(deletedAt!) > TRASH_DAYS * 86_400_000;
}

/** Without a `scope`, those of whoever is here now. What the trash kept long enough is left out. */
export function getLocalDocuments(scope: WorkspaceScope = getWorkspaceScope()): StoredDocumentRecord[] {
  const [docs = [], ...others] = readScopeCopies(scope, WORKSPACE_KEYS.documents).map((copy) =>
    parseDocuments(copy).filter((doc) => !isInTrashTooLong(doc)),
  );
  // The unsent edits of an account's other copy; the rest of it is on the server.
  for (const doc of others.flat().filter((item) => item.localEdit)) {
    const at = docs.findIndex((item) => item.id === doc.id);
    if (at < 0) docs.push(doc);
    else if (!docs[at].localEdit || Date.parse(doc.updatedAt) > Date.parse(docs[at].updatedAt)) docs[at] = doc;
  }
  if (scope.kind !== 'guest') return docs;
  const all = scope.prefix === guestPrefix(FIRST_GUEST) ? takeOverLegacy(docs, scope) : docs;
  return all.filter((doc) => isGuestOwnedDocument(doc) && !isInTrashTooLong(doc));
}

/** Whether the list has an unsent text that the stored one does not have, under any id. */
function hasNewText(docs: StoredDocumentRecord[], scope: WorkspaceScope): boolean {
  const textOf = ({ title, templateId, designConfig, content }: StoredDocumentRecord) =>
    JSON.stringify([title, templateId, designConfig, content]);
  const stored = new Set(readScopeCopies(scope, WORKSPACE_KEYS.documents).flatMap(parseDocuments).map(textOf));
  return docs.some((doc) => doc.localEdit && !stored.has(textOf(doc)));
}

/** Returns false when the browser could not store the list; the one before then stays. */
export function saveLocalDocuments(
  docs: StoredDocumentRecord[],
  scope: WorkspaceScope = getWorkspaceScope()
): boolean {
  const raw = JSON.stringify(docs);
  const write = () => writeScopeRaw(scope, WORKSPACE_KEYS.documents, raw);
  return write() || (hasNewText(docs, scope) && writeWithSpareRoom(scope, write));
}

function putLocalDocument(doc: StoredDocumentRecord, scope?: WorkspaceScope): StoredDocumentRecord {
  const docs = getLocalDocuments(scope);
  const idx = docs.findIndex((d) => d.id === doc.id);
  const next = idx >= 0 ? docs.map((d, i) => (i === idx ? doc : d)) : [doc, ...docs];
  saveLocalDocuments(next, scope);
  return doc;
}

/** Replaces the local record, unsent changes included; a save still running is outdated by it. */
export function upsertLocalDocument(doc: StoredDocumentRecord, scope?: WorkspaceScope): StoredDocumentRecord {
  startContentSave(doc.id);
  return putLocalDocument(doc, scope);
}

/** Takes over what the server has, except the user's unsent changes. Returns the local record. */
export function refreshLocalDocument(
  doc: StoredDocumentRecord,
  sent?: WorkspaceDocumentPatch
): StoredDocumentRecord {
  const mine = getLocalDocuments().find((d) => d.id === doc.id);
  const next = withUnsentEdit(doc, mine, sent);
  if (sent) patchUnsentDraft(mine, next, sent);
  return putLocalDocument(next);
}

/** The server turned out to have this content already: nothing is unsent any more. */
export function settleLocalEdit(id: string, serverUpdatedAt: string): void {
  const mine = getLocalDocuments().find((d) => d.id === id);
  if (!mine?.localEdit) return;
  putLocalDocument({ ...mine, updatedAt: serverUpdatedAt, localEdit: undefined });
}
