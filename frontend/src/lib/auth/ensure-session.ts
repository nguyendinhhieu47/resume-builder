'use client';

import { ApiError } from '@/lib/api-client';
import { endedAccountId } from '@/lib/auth/ended-session';
import { asGuestRequest } from '@/lib/auth/session-lock';
import { isSigningIn } from '@/lib/workspace/handover-note';
import { importGuestDocuments } from '@/lib/workspace/new-documents';
import { GUEST_MARKER_KEY, isSharedPcMode } from '@/lib/workspace/storage';
import {
  hasActiveClientSession,
  isGuestSession,
  readClientUserCookie,
  readLocalJson,
  writeLocalJson,
} from '@/lib/workspace/types';

export interface GuestMarker {
  guestId: string;
  createdAt: string;
}

/** The other tabs wait for the answer, see `asGuestRequest`. */
const GUEST_TIMEOUT_MS = 30_000;

let bootstrapInFlight: Promise<boolean> | null = null;
let importInFlight: Promise<void> | null = null;

export function notifySessionChanged(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('ezcv:session-changed'));
  }
}

export function readGuestMarker(): GuestMarker | null {
  return readLocalJson<GuestMarker | null>(GUEST_MARKER_KEY, null);
}

/** What a guest made before there was a session goes to the server as soon as there is one. */
async function importOnce(): Promise<void> {
  const guestId = readClientUserCookie()?.id;
  if (!guestId) return;
  importInFlight ??= importGuestDocuments(guestId)
    // What was not sent stays in this browser and is tried again later.
    .catch(() => {})
    .finally(() => {
      importInFlight = null;
    });
  await importInFlight;
}

/**
 * Starts a guest session. `false` when it failed or somebody is signing in by now: a guest would
 * take the place of their account, as a second one would of the guest another tab has just become.
 */
async function becomeGuest(): Promise<boolean> {
  if (hasActiveClientSession()) return true;
  if (isSigningIn()) return false;
  const res = await fetch('/api/auth/guest', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ rememberMe: !isSharedPcMode() }),
    credentials: 'include',
    cache: 'no-store',
    signal: AbortSignal.timeout(GUEST_TIMEOUT_MS),
  });
  if (!res.ok) return false;
  const json = (await res.json().catch(() => null)) as { user?: { id?: string } } | null;
  if (json?.user?.id) {
    writeLocalJson<GuestMarker>(GUEST_MARKER_KEY, {
      guestId: json.user.id,
      createdAt: new Date().toISOString(),
    });
  }
  return true;
}

/**
 * Lazily ensures an active server session (registered user or server-backed guest).
 * Deduplicates concurrent calls so rapid clicks never spawn duplicate anonymous accounts.
 *
 * Rejects with a 401 where a signed-in session has just ended: what is open there belongs to that
 * account, so no guest takes over until the person signs in or chooses to go on as one.
 */
export async function ensureSession(): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  if (endedAccountId() !== null) {
    throw new ApiError(401, 'SESSION_ENDED', 'The session has ended; sign in again');
  }

  if (hasActiveClientSession()) {
    if (isGuestSession()) {
      await importOnce();
    }
    return true;
  }

  if (!bootstrapInFlight) {
    bootstrapInFlight = (async () => {
      try {
        if (!(await asGuestRequest(becomeGuest, { isAlone: true }))) return false;
        notifySessionChanged();
        await importOnce();
        return true;
      } catch {
        return false;
      } finally {
        bootstrapInFlight = null;
      }
    })();
  }

  return bootstrapInFlight;
}
