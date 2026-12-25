/**
 * @file tab-only.ts
 * @description Work that closing the tab would take. Whoever signs in without "remember me", or is
 * on a shared computer, leaves nothing behind: their part of the browser is that of the tab. As
 * long as the server has the text that is right; what it did not take exists nowhere else.
 */

import { getLocalDocuments } from './local-documents';
import { listScopeKeys } from './scope-storage';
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

/** For what an editor left behind: unsent texts, and those of a letter that are offered. */
function warnOfTabOnlyWork(event: BeforeUnloadEvent): void {
  const scope = getWorkspaceScope();
  if (!isTabOnly(scope)) return;
  const isOffer = (key: string) => key.startsWith(`${WORKSPACE_KEYS.letterUnsent}:`);
  if (getLocalDocuments(scope).some((doc) => doc.localEdit) || listScopeKeys(scope).some(isOffer)) event.preventDefault();
}

/** From now on this tab asks before it closes with such work, on any page. Calling it again changes nothing. */
export const watchTabOnlyWork = (): void => window.addEventListener('beforeunload', warnOfTabOnlyWork);
