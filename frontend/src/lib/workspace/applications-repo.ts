import type { JobApplication, JobContact } from '@/contracts/job-tracker.contract';
import { ApiError, apiClient } from '@/lib/api-client';
import { ensureSession, resolveMigratedDocumentId } from '@/lib/auth/ensure-session';
import { SEED_APPLICATIONS } from './seed-data';
import { hasActiveClientSession, hasRegisteredSession, isGuestSession } from './types';
import {
  readScopedJson,
  readScopedRaw,
  WORKSPACE_KEYS,
  writeScopedJson,
} from './storage';

export function getLocalApplications(): JobApplication[] {
  if (typeof window === 'undefined') return [];
  const raw = readScopedRaw(WORKSPACE_KEYS.applications);
  if (!raw) {
    if (hasRegisteredSession()) {
      return [];
    }
    writeScopedJson(WORKSPACE_KEYS.applications, SEED_APPLICATIONS);
    return SEED_APPLICATIONS;
  }
  const parsed = readScopedJson<unknown>(WORKSPACE_KEYS.applications, []);
  return Array.isArray(parsed) ? (parsed as JobApplication[]) : [];
}

export function saveLocalApplications(items: JobApplication[]): void {
  writeScopedJson(WORKSPACE_KEYS.applications, items);
}

/** What a new application is made from. */
export type NewJobApplication = Omit<JobApplication, 'id' | 'createdAt' | 'updatedAt' | 'contacts'> & {
  contacts?: JobContact[];
};

/**
 * Made without a server (or one of the samples), so the server does not know its id. The server's
 * own records carry the owner's `userId`.
 */
function isOnlyHere(item: JobApplication): boolean {
  return !('userId' in item);
}

function findLocal(id: string): JobApplication | undefined {
  return getLocalApplications().find((item) => item.id === id);
}

/* ── Deletes that have not been confirmed ─────────────────────
   Written down before the request leaves: when the page closes and the request then fails (an
   expired token cannot be renewed any more), the next load finishes the delete. */

const runningDeletes = new Set<string>();

function readUnconfirmedDeletes(): string[] {
  const ids = readScopedJson<unknown>(WORKSPACE_KEYS.applicationsDeleting, []);
  return Array.isArray(ids) ? ids.filter((id) => typeof id === 'string') : [];
}

function setUnconfirmedDelete(id: string, isUnconfirmed: boolean): void {
  const others = readUnconfirmedDeletes().filter((other) => other !== id);
  writeScopedJson(WORKSPACE_KEYS.applicationsDeleting, isUnconfirmed ? [...others, id] : others);
}

async function deleteOnServer(id: string): Promise<void> {
  runningDeletes.add(id);
  try {
    // Not after an `await`, and `keepalive`: this also runs while the page is closing.
    await apiClient(`/applications/${encodeURIComponent(id)}`, { method: 'DELETE', keepalive: true });
  } catch (err) {
    // Someone else deleted it first.
    if (!(err instanceof ApiError && err.status === 404)) throw err;
  } finally {
    runningDeletes.delete(id);
  }
  saveLocalApplications(getLocalApplications().filter((item) => item.id !== id));
  setUnconfirmedDelete(id, false);
}

function finishUnconfirmedDeletes(serverItems: JobApplication[]): void {
  for (const id of readUnconfirmedDeletes()) {
    if (runningDeletes.has(id)) continue;
    if (serverItems.some((item) => item.id === id)) {
      // Still written down when this fails; the next load tries again.
      void deleteOnServer(id).catch(() => {});
    } else {
      setUnconfirmedDelete(id, false);
    }
  }
}

/* ── Reading and writing ────────────────────────────────────── */

/** The applications, with the `error` that made them the copy stored on this device. */
export async function loadJobApplications(): Promise<{ items: JobApplication[]; error: unknown }> {
  const deleting = readUnconfirmedDeletes();
  let items: JobApplication[] | null = null;
  let error: unknown = null;

  if (hasActiveClientSession()) {
    try {
      const data = await apiClient<{ items: JobApplication[] }>('/applications', {
        cache: 'no-store',
      });
      if (Array.isArray(data.items)) {
        // Not getLocalApplications(), which would add the samples.
        const stored = isGuestSession()
          ? readScopedJson<JobApplication[]>(WORKSPACE_KEYS.applications, [])
          : [];
        items = [...data.items, ...(Array.isArray(stored) ? stored.filter(isOnlyHere) : [])];
        saveLocalApplications(items);
        finishUnconfirmedDeletes(data.items);
      }
    } catch (err) {
      error = err;
    }
  }

  items ??= getLocalApplications();
  return { items: items.filter((item) => !deleting.includes(item.id)), error };
}

export async function fetchJobApplications(): Promise<JobApplication[]> {
  return (await loadJobApplications()).items;
}

/** Rejects when there is a server session and the server did not store it. */
export async function createJobApplication(input: NewJobApplication): Promise<JobApplication> {
  const wasRegistered = hasRegisteredSession();
  // One key per user action: the 401 re-send and the transport retry reuse it.
  const idempotencyKey = crypto.randomUUID();
  const contacts = input.contacts ?? [];

  const send = async () => {
    const created = await apiClient<JobApplication>('/applications', {
      method: 'POST',
      headers: { 'Idempotency-Key': idempotencyKey },
      body: { ...withServerDocumentIds(input), contacts },
    });
    saveLocalApplications([created, ...getLocalApplications().filter((a) => a.id !== created.id)]);
    return created;
  };

  await ensureSession();
  if (hasActiveClientSession()) {
    try {
      return await send();
    } catch (err) {
      const isExpiredGuest = err instanceof ApiError && err.status === 401 && !wasRegistered;
      if (!isExpiredGuest) throw err;
      await ensureSession();
      if (hasActiveClientSession()) return send();
    }
  }

  const now = new Date().toISOString();
  const created: JobApplication = {
    ...input,
    id: crypto.randomUUID(),
    contacts,
    createdAt: now,
    updatedAt: now,
  };
  saveLocalApplications([created, ...getLocalApplications()]);
  return created;
}

/** Starting a guest session moves this device's documents to the server under new ids. */
function withServerDocumentIds<T extends Partial<JobApplication>>(patch: T): T {
  const next = { ...patch };
  if (next.resumeId) next.resumeId = resolveMigratedDocumentId(next.resumeId);
  if (next.coverLetterId) next.coverLetterId = resolveMigratedDocumentId(next.coverLetterId);
  return next;
}

const CLEARABLE_TEXTS = ['jobUrl', 'jobDescription', 'salaryRange', 'notes'] as const;

/** The server reads null as "no change", so a text the person emptied goes as ''. */
function toServerPatch(patch: Partial<JobApplication>): Partial<JobApplication> {
  const next = withServerDocumentIds(patch);
  for (const key of CLEARABLE_TEXTS) if (next[key] === null) next[key] = '';
  return next;
}

/** Rejects when the server did not store it; null when there is nothing to change. */
export async function updateJobApplicationItem(
  id: string,
  patch: Partial<JobApplication>
): Promise<JobApplication | null> {
  const local = findLocal(id);
  if (!local || !isOnlyHere(local)) {
    await ensureSession();
    if (!hasActiveClientSession()) return null;
    const updated = await apiClient<JobApplication>(`/applications/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: toServerPatch(patch),
    });
    saveLocalApplications(getLocalApplications().map((a) => (a.id === id ? updated : a)));
    return updated;
  }

  const updated: JobApplication = { ...local, ...patch, updatedAt: new Date().toISOString() };
  saveLocalApplications(getLocalApplications().map((a) => (a.id === id ? updated : a)));
  return updated;
}

/** Rejects when the server still has it. */
export async function deleteJobApplicationItem(id: string): Promise<void> {
  const local = findLocal(id);
  if (hasActiveClientSession() && !(local && isOnlyHere(local))) {
    setUnconfirmedDelete(id, true);
    try {
      await deleteOnServer(id);
    } catch (err) {
      setUnconfirmedDelete(id, false);
      throw err;
    }
    return;
  }
  saveLocalApplications(getLocalApplications().filter((a) => a.id !== id));
}
