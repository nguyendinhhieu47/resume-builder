/**
 * @file target-jd-store.ts
 * @description The job description pasted for one CV, kept in this browser only.
 */

import {
  WORKSPACE_KEYS,
  documentScopedKey,
  readScopedRaw,
  removeScopedKey,
  writeScopedRaw,
} from '../../../lib/workspace/storage.ts';

const jdKey = (docId: string) => documentScopedKey(WORKSPACE_KEYS.documentTargetJd, docId);

export function loadTargetJd(docId: string): string {
  return readScopedRaw(jdKey(docId)) ?? '';
}

/** An empty text removes the key. Returns false when the browser could not store the text. */
export function saveTargetJd(docId: string, text: string): boolean {
  if (text === '') {
    removeScopedKey(jdKey(docId));
    return true;
  }
  return writeScopedRaw(jdKey(docId), text);
}
