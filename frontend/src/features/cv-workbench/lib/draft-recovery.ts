/**
 * @file draft-recovery.ts
 * @description Chooses between the server copy of a document and the local `activeDraft` mirror
 * so edits that never reached the server (closed tab, oversize keepalive) are not lost.
 */

import type { CvDetail } from '@/contracts/cv.contract';

/** The local mirror record: a CV plus the time the mirror was written. */
export type DraftRecord = CvDetail & { draftSavedAt?: string };

function sameEditableState(a: CvDetail, b: CvDetail): boolean {
  return (
    a.title === b.title &&
    a.templateId === b.templateId &&
    JSON.stringify(a.designConfig ?? null) === JSON.stringify(b.designConfig ?? null) &&
    JSON.stringify(a.content) === JSON.stringify(b.content)
  );
}

/**
 * Returns the local draft when it is for the same document, was saved after the server copy's
 * `updatedAt`, and actually differs; otherwise the server copy. The caller marks the CV dirty
 * when `useLocal` is true so the normal autosave pushes it.
 */
export function pickNewerDraft(
  server: CvDetail,
  local: DraftRecord | null | undefined
): { cv: CvDetail; useLocal: boolean } {
  if (!local || local.id !== server.id || !local.content?.personalInfo) {
    return { cv: server, useLocal: false };
  }
  const draftAt = Date.parse(local.draftSavedAt ?? '');
  const serverAt = Date.parse(server.updatedAt);
  if (Number.isNaN(draftAt) || Number.isNaN(serverAt) || draftAt <= serverAt) {
    return { cv: server, useLocal: false };
  }
  if (sameEditableState(server, local)) return { cv: server, useLocal: false };
  // Keep the server's metadata (updatedAt for conflict checks); take the user's edits.
  const { draftSavedAt: _draftSavedAt, ...draft } = local;
  void _draftSavedAt;
  return {
    cv: {
      ...server,
      title: draft.title,
      templateId: draft.templateId,
      designConfig: draft.designConfig,
      content: draft.content,
    },
    useLocal: true,
  };
}
