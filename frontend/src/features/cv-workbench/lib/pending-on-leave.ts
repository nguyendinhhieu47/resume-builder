import { registerWorkspaceCleanupHook } from '@/lib/workspace/storage';
import type { WorkOwner } from '@/lib/workspace/work-owner';

import type { PendingKeywords } from './pending-keywords';

interface Options {
  /** Runs a change and has it on the page, and in the builder's session, when it returns. */
  atOnce: (change: () => void) => void;
  getOwner: () => WorkOwner;
}

/**
 * What becomes of a text that was typed and not added when the page goes. It is added first, so
 * that the draft written by the same event (`use-cv-save.ts`) has it, and the warning before
 * closing knows of it. After a sign-out or a guest reset it goes with the CV instead: adding it
 * would make a new edit, and that would be stored again.
 */
export function addPendingOnLeave(keywords: PendingKeywords, { atOnce, getOwner }: Options): () => void {
  const listeners = new AbortController();
  // In the capture phase: a form opens after the builder, and would else come after it here.
  const options = { capture: true, signal: listeners.signal };
  for (const type of ['beforeunload', 'pagehide']) {
    window.addEventListener(type, () => atOnce(keywords.addAll), options);
  }
  const unregister = registerWorkspaceCleanupHook((whose) => {
    // An account's CV that waits for its author to sign in again is not the guest's.
    if (whose === 'everyone' || getOwner().isGuest) keywords.forget();
  });
  return () => {
    listeners.abort();
    unregister();
  };
}
