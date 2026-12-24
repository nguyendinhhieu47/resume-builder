/**
 * @file draft-store.ts
 * @description Updates the stored draft without the editor, which may be gone by then.
 */

import { WORKSPACE_KEYS, readScopedJson, writeScopedJson } from '../../../lib/workspace/storage.ts';
import { documentFingerprint } from './document-sync.ts';
import type { DraftRecord } from './draft-recovery.ts';

/** The server has taken this content: a draft that holds exactly that is no longer unsent. */
export function settleStoredDraft(
  docId: string,
  fingerprint: string,
  serverUpdatedAt: string | null
): void {
  const draft = readScopedJson<DraftRecord | null>(WORKSPACE_KEYS.activeDraft, null);
  if (draft?.id !== docId || !draft.unsent || !draft.content) return;
  if (documentFingerprint(draft) !== fingerprint) return;
  writeScopedJson(WORKSPACE_KEYS.activeDraft, { ...draft, unsent: false, serverUpdatedAt });
}
