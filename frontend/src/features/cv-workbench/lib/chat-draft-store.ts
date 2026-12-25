/**
 * @file chat-draft-store.ts
 * @description The question that came back unanswered, one per CV, kept in this browser until it is
 * sent or emptied. Of its files only the names are kept: their text would fill the storage.
 */

import { resolveMigratedDocumentId } from '../../../lib/workspace/document-moves.ts';
import { readScopeJson, removeScopeKey, writeScopeRaw } from '../../../lib/workspace/scope-storage.ts';
import { writeWithSpareRoom } from '../../../lib/workspace/spare-room.ts';
import { documentScopedKey, WORKSPACE_KEYS, type WorkspaceScope } from '../../../lib/workspace/storage.ts';

export interface ReturnedQuestion {
  text: string;
  files: string[];
}

const keyOf = (docKey: string) => documentScopedKey(WORKSPACE_KEYS.chatQuestion, resolveMigratedDocumentId(docKey));

export function loadReturnedQuestion(docKey: string, scope: WorkspaceScope): ReturnedQuestion | null {
  const stored = readScopeJson<Partial<ReturnedQuestion> | null>(scope, keyOf(docKey), null);
  if (typeof stored?.text !== 'string') return null;
  return { text: stored.text, files: Array.isArray(stored.files) ? stored.files : [] };
}

/** An empty question removes it. */
export function saveReturnedQuestion(docKey: string, question: ReturnedQuestion, scope: WorkspaceScope): void {
  const key = keyOf(docKey);
  if (!question.text.trim() && question.files.length === 0) return removeScopeKey(scope, key);
  const write = () => writeScopeRaw(scope, key, JSON.stringify(question));
  if (!write()) writeWithSpareRoom(scope, write);
}
