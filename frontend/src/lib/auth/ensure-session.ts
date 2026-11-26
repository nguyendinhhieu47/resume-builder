'use client';

import {
  hasActiveClientSession,
  isGuestSession,
  readLocalJson,
  writeLocalJson,
  type StoredDocumentRecord,
} from '@/lib/workspace/types';

const GUEST_MARKER_KEY = 'ezcv_guest_marker';
const LOCAL_MIGRATED_KEY = 'ezcv_local_migrated_v1';
const DOCS_KEY = 'ezcv_documents_v1';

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
  } catch {
    // Ignore storage errors
  }
}

async function migrateLocalDocumentsOnce(): Promise<void> {
  if (typeof window === 'undefined') return;
  try {
    if (window.localStorage.getItem(LOCAL_MIGRATED_KEY) === '1') return;
  } catch {
    return;
  }

  if (!migrationInFlight) {
    migrationInFlight = (async () => {
      try {
        const localDocs = readLocalJson<StoredDocumentRecord[]>(DOCS_KEY, []);
        const activeDocs = Array.isArray(localDocs)
          ? localDocs.filter((d) => !d.deletedAt && d.content)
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
          const res = await fetch('/api/proxy/documents/import', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({ items: payload }),
          });
          if (res.ok) {
            const json = (await res.json().catch(() => null)) as { items?: StoredDocumentRecord[] } | null;
            if (json?.items && Array.isArray(json.items)) {
              writeLocalJson(DOCS_KEY, json.items);
            }
          }
        }
        window.localStorage.setItem(LOCAL_MIGRATED_KEY, '1');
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
 */
export async function ensureSession(): Promise<boolean> {
  if (typeof window === 'undefined') return false;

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
