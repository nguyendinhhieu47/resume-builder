'use client';

import { clearAllWorkspaceClientData } from '@/lib/workspace-store';

import { broadcastAuthEvent } from './client-session';
import { endSession } from './end-session';

/**
 * Signs this browser out, in every tab: ends the session, removes what the person's workspace left
 * here, and tells the other tabs. The caller then leaves the page.
 */
export async function signOutBrowser(): Promise<void> {
  await endSession();
  clearAllWorkspaceClientData();
  broadcastAuthEvent('logout');
}
