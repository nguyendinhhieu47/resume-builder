/**
 * @file tab-only.ts
 * @description Work that closing the tab would take. Whoever signs in without "remember me", or is
 * on a shared computer, leaves nothing behind: their part of the browser is that of the tab. As
 * long as the server has the text that is right; what it did not take exists nowhere else.
 */

import { isTakingLong } from './slow-save';
import { getWorkspaceScope, WORKSPACE_KEYS, type WorkspaceScope } from './storage';
import type { WorkOwner } from './work-owner';

export const isTabOnly = ({ storage }: WorkspaceScope): boolean =>
  storage !== null && storage === window.sessionStorage;

/** Where the work of whoever is here stays, for the messages that say so. */
export const workPlace = (): 'tab' | 'device' => (isTabOnly(getWorkspaceScope()) ? 'tab' : 'device');

/**
 * Whether the text of an open editor goes with the tab. `isUnreached`: the last save did not
 * reach the server. The moment between typing and saving is no reason to ask.
 */
export const goesWithTab = (owner: WorkOwner, isUnreached: boolean): boolean =>
  isUnreached && isTabOnly(owner.scope());

interface StoredDraft {
  /** Of a CV, and of a letter. */
  unsent?: boolean;
  pending?: boolean;
  unreached?: boolean;
  draftSavedAt?: string;
}

/** A draft is written with every change, so one that was just typed may still be on its way. */
const isLeft = (draft: StoredDraft | null): boolean =>
  (draft?.unsent === true || draft?.pending === true) &&
  (draft.unreached === true || isTakingLong(Date.parse(draft.draftSavedAt ?? '') || 0));

/** Whether a stored value holds text that the server does not have. */
const HOLDS_UNSENT: Record<string, (value: unknown) => boolean> = {
  [WORKSPACE_KEYS.documents]: (docs) => (docs as Array<{ localEdit?: unknown }>).some((doc) => doc.localEdit),
  [WORKSPACE_KEYS.activeDraft]: (draft) => isLeft(draft as StoredDraft),
  [WORKSPACE_KEYS.coverLetterDraft]: (draft) => isLeft(draft as StoredDraft),
  [WORKSPACE_KEYS.letterUnsent]: (offered) => (offered as unknown[]).length > 0,
  // Asked and not answered, so it is not in the chat either. What was only typed is no reason to ask.
  [WORKSPACE_KEYS.chatQuestion]: (question) => {
    const { text, isTyped } = question as { text: string; isTyped?: boolean };
    return !isTyped && text.trim() !== '';
  },
};

/** The name of a workspace key, without its person and its document. */
const nameOf = (key: string) => /^ezcv_(?:user:[^:]+|guest(?:-\d+)?):([^:]+)/.exec(key)?.[1] ?? '';

/** For what an editor left behind, also of somebody whose session is over. */
function warnOfTabOnlyWork(event: BeforeUnloadEvent): void {
  try {
    const { sessionStorage: tab } = window;
    const keys = Array.from({ length: tab.length }, (_, index) => tab.key(index) ?? '');
    const isUnsent = (key: string) => {
      try {
        return HOLDS_UNSENT[nameOf(key)]?.(JSON.parse(tab.getItem(key) ?? 'null')) ?? false;
      } catch {
        // Not of this version.
        return false;
      }
    };
    if (keys.some(isUnsent)) event.preventDefault();
  } catch {
    // Blocked storage.
  }
}

/** From now on this tab asks before it closes with such work, on any page. Calling it again changes nothing. */
export const watchTabOnlyWork = (): void => window.addEventListener('beforeunload', warnOfTabOnlyWork);
