/**
 * @file draft-recovery.ts
 * @description Chooses between the server copy of a document and the local `activeDraft` mirror
 * so edits that never reached the server (closed tab, oversize keepalive) are not lost.
 */

import type { CvDetail } from '@/contracts/cv.contract';
import { UNKNOWN_SERVER_VERSION } from '../../../lib/workspace/local-edits.ts';
import { documentFingerprint, isNewerTimestamp } from './document-sync.ts';

/** The local mirror record: a CV plus the time the mirror was written. */
export type DraftRecord = CvDetail & {
  draftSavedAt?: string;
  /** Fingerprints of saves that had no answer yet when the mirror was written. */
  pendingWrites?: string[];
  /** The server's `updatedAt` the edits are based on; null when the server never had the CV. */
  serverUpdatedAt?: string | null;
  /** Whether the server lacks these edits. Undefined in drafts from before this was recorded. */
  unsent?: boolean;
  /** A save of these edits, or of earlier ones, did not reach the server. */
  unreached?: boolean;
};

export interface PickedDraft {
  cv: CvDetail;
  useLocal: boolean;
  /**
   * The server version the picked content is based on; send it as `expectedUpdatedAt`. When the
   * document changed elsewhere since the draft was made, the server then refuses the save and
   * the user is asked, instead of the draft silently replacing that change.
   */
  baseUpdatedAt: string;
}

/**
 * Returns the local draft when it is for the same document, holds edits the server does not have,
 * and actually differs; otherwise the server copy. An unsent draft is never judged by its time:
 * the server copy also gets newer without it, and clocks differ. The caller marks the CV dirty
 * when `useLocal` is true so the normal autosave pushes it.
 */
export function pickNewerDraft(server: CvDetail, local: DraftRecord | null | undefined): PickedDraft {
  const serverCopy: PickedDraft = { cv: server, useLocal: false, baseUpdatedAt: server.updatedAt };
  if (!local || local.id !== server.id || !local.content?.personalInfo) return serverCopy;
  if (local.unsent === false) return serverCopy;

  const serverFingerprint = documentFingerprint(server);
  if (documentFingerprint(local) === serverFingerprint) return serverCopy;

  // Nobody else touched the server copy: it is the version the draft started from, or an older
  // save of our own that landed after the draft was written. Clocks do not matter then.
  const onlyOurs =
    Date.parse(local.serverUpdatedAt ?? '') === Date.parse(server.updatedAt) ||
    Boolean(local.pendingWrites?.includes(serverFingerprint));
  if (local.unsent === undefined) {
    if (Number.isNaN(Date.parse(local.draftSavedAt ?? ''))) return serverCopy;
    if (!onlyOurs && !isNewerTimestamp(local.draftSavedAt, server.updatedAt)) return serverCopy;
  }
  const unknownBase = local.unsent ? UNKNOWN_SERVER_VERSION : server.updatedAt;

  // Keep the server's metadata; take the user's edits.
  return {
    cv: {
      ...server,
      title: local.title,
      templateId: local.templateId,
      designConfig: local.designConfig,
      content: local.content,
    },
    useLocal: true,
    baseUpdatedAt: onlyOurs ? server.updatedAt : (local.serverUpdatedAt ?? unknownBase),
  };
}

/** The most recently saved of the drafts that should replace the server copy, else that copy. */
export function pickNewestDraft(
  server: CvDetail,
  drafts: ReadonlyArray<DraftRecord | null | undefined>
): PickedDraft {
  let best = pickNewerDraft(server, null);
  let bestSavedAt: string | undefined;
  for (const draft of drafts) {
    const picked = pickNewerDraft(server, draft);
    if (picked.useLocal && (!best.useLocal || isNewerTimestamp(draft?.draftSavedAt, bestSavedAt))) {
      best = picked;
      bestSavedAt = draft?.draftSavedAt;
    }
  }
  return best;
}
