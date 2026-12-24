/**
 * @file save-session.ts
 * @description What the save hooks of one open CV share outside of React state, because timers,
 * unload handlers and answers of the server need the current value, not that of a render.
 */

import type { CvDetail } from '@/contracts/cv.contract';
import type { WorkOwner } from '@/lib/workspace/work-owner';

export interface SaveSession {
  /** The content on screen and whether it holds edits that are not saved. */
  cv: CvDetail;
  dirty: boolean;
  atsScore: number;
  /** The CV the ATS score was computed from (evaluation reads the deferred value). */
  atsScoredCv: CvDetail;
  documentId: string | undefined;
  /** Whose CV it is: only they may save it, and its draft stays with them. */
  owner: WorkOwner;
  /** Only a timestamp the server gave; a local one would make it refuse the next save. */
  serverUpdatedAt: string | null;
  mounted: boolean;
  /** Until the CV is loaded the screen shows starter content, which must not be saved as the CV. */
  hydrated: boolean;
  hydratedDocumentId: string | null;
  /** The document could not be loaded, so the starter content on screen must not replace it. */
  loadFailed: boolean;
  /** The CV on screen when the workspace was cleared (sign-out); it must not be written back. */
  clearedCv: CvDetail | null;
}

export function createSaveSession(
  current: Pick<SaveSession, 'cv' | 'dirty' | 'atsScore' | 'atsScoredCv' | 'documentId' | 'owner'>
): SaveSession {
  return {
    ...current,
    serverUpdatedAt: null,
    mounted: false,
    hydrated: false,
    hydratedDocumentId: null,
    loadFailed: false,
    clearedCv: null,
  };
}
