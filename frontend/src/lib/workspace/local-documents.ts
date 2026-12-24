/**
 * @file local-documents.ts
 * @description This browser's copies of a person's documents, and which answer may change them.
 */

import type { WorkspaceDocumentPatch } from './documents-repo';
import { patchUnsentDraft, withUnsentEdit } from './local-edits';
import { readScopeJson, writeScopeRaw } from './scope-storage';
import {
  getWorkspaceScope,
  isGuestOwnedDocument,
  registerWorkspaceCleanupHook,
  WORKSPACE_KEYS,
  type WorkspaceScope,
} from './storage';
import type { StoredDocumentRecord } from './types';
import type { WorkOwner } from './work-owner';

const LEGACY_DOCS_KEY = 'ezcv_documents_v1';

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
      const isTakenOver = owner.isGuest && owner.access() === 'other-account';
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

/** Without a `scope`, those of whoever is here now. */
export function getLocalDocuments(scope: WorkspaceScope = getWorkspaceScope()): StoredDocumentRecord[] {
  const parsed = readScopeJson<unknown>(scope, WORKSPACE_KEYS.documents, []);
  let docs = Array.isArray(parsed) ? (parsed as StoredDocumentRecord[]) : [];

  if (scope.kind === 'guest') {
    if (typeof window !== 'undefined') {
      try {
        const legacyRaw = window.localStorage.getItem(LEGACY_DOCS_KEY);
        if (legacyRaw) {
          const legacyParsed = JSON.parse(legacyRaw) as unknown;
          window.localStorage.removeItem(LEGACY_DOCS_KEY);
          if (Array.isArray(legacyParsed)) {
            const guestLegacy = (legacyParsed as StoredDocumentRecord[]).filter((d) =>
              isGuestOwnedDocument(d)
            );
            if (guestLegacy.length > 0) {
              const seen = new Set(docs.map((d) => d.id));
              const merged = [...docs, ...guestLegacy.filter((d) => !seen.has(d.id))];
              saveLocalDocuments(merged, scope);
              docs = merged;
            }
          }
        }
      } catch {
        // Ignore malformed legacy storage
      }
    }
    return docs.filter((d) => isGuestOwnedDocument(d));
  }

  return docs;
}

/** Returns false when the browser could not store the list. */
export function saveLocalDocuments(
  docs: StoredDocumentRecord[],
  scope: WorkspaceScope = getWorkspaceScope()
): boolean {
  return writeScopeRaw(scope, WORKSPACE_KEYS.documents, JSON.stringify(docs));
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
