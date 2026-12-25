/**
 * @file target-jd-store.ts
 * @description The job description pasted for one CV, kept in this browser only. `scope` is the
 * part of the browser's data of whoever opened the CV.
 */

import {
  readScopeRaw,
  removeScopeKey,
  writeScopeRaw,
} from '../../../lib/workspace/scope-storage.ts';
import {
  WORKSPACE_KEYS,
  documentScopedKey,
  getWorkspaceScope,
} from '../../../lib/workspace/storage.ts';

const jdKey = (docId: string) => documentScopedKey(WORKSPACE_KEYS.documentTargetJd, docId);

export function loadTargetJd(docId: string, scope = getWorkspaceScope()): string {
  return readScopeRaw(scope, jdKey(docId)) ?? '';
}

/** An empty text removes the key. Returns false when the browser could not store the text. */
export function saveTargetJd(docId: string, text: string, scope = getWorkspaceScope()): boolean {
  if (text === '') {
    removeScopeKey(scope, jdKey(docId));
    return true;
  }
  return writeScopeRaw(scope, jdKey(docId), text);
}
