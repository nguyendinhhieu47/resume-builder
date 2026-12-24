'use client';

import {
  hasActiveClientSession,
  isGuestSession,
  readClientUserCookie,
  readLocalJson,
  writeLocalJson,
  type StoredDocumentRecord,
} from '@/lib/workspace/types';
import {
  GUEST_MARKER_KEY,
  isGuestOwnedDocument,
  isSharedPcMode,
  LOCAL_MIGRATED_KEY,
  moveDocumentScopedData,
  readScopedJson,
  WORKSPACE_KEYS,
  writeScopedJson,
} from '@/lib/workspace/storage';
import { recordDocumentMoves, type DocumentMove } from '@/lib/workspace/document-moves';
import { ApiError } from '@/lib/api-client';
import { endedAccountId } from '@/lib/auth/ended-session';
import {
  payloadFingerprint,
  resolveImportKey,
  type PendingImportKey,
} from '@/lib/auth/import-idempotency';

// The Idempotency-Key of an unfinished guest import run, kept across retries so a lost
// response is replayed by the server instead of importing the documents twice.
const PENDING_IMPORT_KEY = 'ezcv_guest_import_key';

export interface GuestMarker {
  guestId: string;
  createdAt: string;
}

let bootstrapInFlight: Promise<boolean> | null = null;
let migrationInFlight: Promise<void> | null = null;

export function notifySessionChanged(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('ezcv:session-changed'));
  }
}

export function readGuestMarker(): GuestMarker | null {
  return readLocalJson<GuestMarker | null>(GUEST_MARKER_KEY, null);
}

export function clearGuestMarker(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(GUEST_MARKER_KEY);
    window.localStorage.removeItem(LOCAL_MIGRATED_KEY);
    window.localStorage.removeItem(PENDING_IMPORT_KEY);
  } catch {
    // Ignore storage errors
  }
}

async function migrateLocalDocumentsOnce(): Promise<void> {
  if (typeof window === 'undefined') return;
  const currentGuestId = readClientUserCookie()?.id || 'guest';
  try {
    if (window.localStorage.getItem(LOCAL_MIGRATED_KEY) === currentGuestId) return;
  } catch {
    return;
  }

  if (!migrationInFlight) {
    migrationInFlight = (async () => {
      try {
        const localDocs = readScopedJson<StoredDocumentRecord[]>(WORKSPACE_KEYS.documents, []);
        const activeDocs = Array.isArray(localDocs)
          ? localDocs.filter((d) => !d.deletedAt && d.content && isGuestOwnedDocument(d))
          : [];
        const trashedLocal = Array.isArray(localDocs)
          ? localDocs.filter((d) => Boolean(d.deletedAt) && isGuestOwnedDocument(d))
          : [];
        if (activeDocs.length > 0) {
          const payload = activeDocs.slice(0, 5).map((d) => ({
            docType: d.docType || 'resume',
            linkedResumeId: d.linkedResumeId ?? null,
            title: d.title || 'Untitled Resume',
            slug: d.slug || '',
            templateId: d.templateId || 'harvard-ats-clean',
            designConfig: d.designConfig ?? {},
            content: d.content,
          }));
          const body = JSON.stringify({ items: payload });
          const run = resolveImportKey(
            readLocalJson<PendingImportKey | null>(PENDING_IMPORT_KEY, null),
            currentGuestId,
            payloadFingerprint(body),
            () => crypto.randomUUID()
          );
          writeLocalJson<PendingImportKey>(PENDING_IMPORT_KEY, run);
          const res = await fetch('/api/v1/documents/import', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Idempotency-Key': run.key },
            credentials: 'include',
            body,
          });
          if (!res.ok) {
            return;
          }
          const json = (await res.json().catch(() => null)) as { items?: StoredDocumentRecord[] } | null;
          if (json?.items && Array.isArray(json.items)) {
            const count = Math.min(activeDocs.length, json.items.length);
            const moves: DocumentMove[] = [];
            for (let i = 0; i < count; i++) {
              const { id: to, updatedAt } = json.items[i];
              if (!activeDocs[i]?.id || !to) continue;
              moves.push({ id: activeDocs[i].id, to, updatedAt: updatedAt ?? null });
              moveDocumentScopedData(activeDocs[i].id, to, updatedAt);
            }
            writeScopedJson(WORKSPACE_KEYS.documents, [...json.items, ...trashedLocal]);
            // Last: an open editor takes over the new id while it is told.
            recordDocumentMoves(moves);
          }
        }
        window.localStorage.setItem(LOCAL_MIGRATED_KEY, currentGuestId);
        window.localStorage.removeItem(PENDING_IMPORT_KEY);
      } catch {
        // Retry next time if offline
      } finally {
        migrationInFlight = null;
      }
    })();
  }
  await migrationInFlight;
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
      await migrateLocalDocumentsOnce();
    }
    return true;
  }

  if (!bootstrapInFlight) {
    bootstrapInFlight = (async () => {
      try {
        const res = await fetch('/api/auth/guest', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ rememberMe: !isSharedPcMode() }),
          credentials: 'include',
          cache: 'no-store',
        });
        if (!res.ok) return false;
        const json = (await res.json().catch(() => null)) as { user?: { id?: string } } | null;
        if (json?.user?.id) {
          writeLocalJson<GuestMarker>(GUEST_MARKER_KEY, {
            guestId: json.user.id,
            createdAt: new Date().toISOString(),
          });
        }
        notifySessionChanged();
        await migrateLocalDocumentsOnce();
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
