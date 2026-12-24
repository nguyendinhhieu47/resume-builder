import type { JobApplication, JobContact } from '@/contracts/job-tracker.contract';
import { ApiError, apiClient } from '@/lib/api-client';
import { beforeSessionEnds } from '@/lib/auth/end-session';
import { ensureSession } from '@/lib/auth/ensure-session';
import { resolveMigratedDocumentId } from './document-moves';
import { sendNewApplications } from './new-applications';
import { isSampleApplication, SEED_APPLICATIONS } from './seed-data';
import { hasActiveClientSession, hasRegisteredSession, isGuestSession } from './types';
import {
  readScopedJson,
  readScopedRaw,
  WORKSPACE_KEYS,
  writeScopedJson,
} from './storage';
import { checkAuthor, createWorkOwner } from './work-owner';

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

function removeLocal(id: string): void {
  saveLocalApplications(getLocalApplications().filter((item) => item.id !== id));
}

/* ── Deletes that have not been confirmed ─────────────────────
   Written down before the request leaves: when the page closes and the request then fails (an
   expired token cannot be renewed any more), the next load finishes the delete. */

type DeleteList = typeof WORKSPACE_KEYS.applicationsDeleting | typeof WORKSPACE_KEYS.applicationsDeleteHeld;

function readIds(list: DeleteList): string[] {
  const ids = readScopedJson<unknown>(list, []);
  return Array.isArray(ids) ? ids.filter((id) => typeof id === 'string') : [];
}

function setListed(list: DeleteList, id: string, isListed: boolean): void {
  const others = readIds(list).filter((other) => other !== id);
  writeScopedJson(list, isListed ? [...others, id] : others);
}

const setUnconfirmedDelete = (id: string, isUnconfirmed: boolean) =>
  setListed(WORKSPACE_KEYS.applicationsDeleting, id, isUnconfirmed);

const runningDeletes = new Map<string, Promise<void>>();

function deleteOnServer(id: string): Promise<void> {
  const running = runningDeletes.get(id);
  if (running) return running;
  const request = requestDelete(id).finally(() => runningDeletes.delete(id));
  runningDeletes.set(id, request);
  return request;
}

async function requestDelete(id: string): Promise<void> {
  try {
    // Not after an `await`, and `keepalive`: this also runs while the page is closing.
    await apiClient(`/applications/${encodeURIComponent(id)}`, { method: 'DELETE', keepalive: true });
  } catch (err) {
    // Someone else deleted it first.
    if (!(err instanceof ApiError && err.status === 404)) throw err;
  }
  removeLocal(id);
  setUnconfirmedDelete(id, false);
}

function finishUnconfirmedDeletes(serverItems: JobApplication[]): void {
  for (const id of readIds(WORKSPACE_KEYS.applicationsDeleting)) {
    if (runningDeletes.has(id)) continue;
    if (serverItems.some((item) => item.id === id)) {
      // Still written down when this fails; the next load tries again.
      void deleteOnServer(id).catch(() => {});
    } else {
      setUnconfirmedDelete(id, false);
    }
  }
}

/* ── Deletes that can still be undone, of a hidden page ───────
   The page may be killed without notice. Whoever loads the list next finishes them. */

/** False when it could not be written down. */
export function holdApplicationDelete(id: string): boolean {
  setListed(WORKSPACE_KEYS.applicationsDeleteHeld, id, true);
  return readIds(WORKSPACE_KEYS.applicationsDeleteHeld).includes(id);
}

/** False when another page has taken it over; it can no longer be undone then. */
export function releaseApplicationDelete(id: string): boolean {
  if (!readIds(WORKSPACE_KEYS.applicationsDeleteHeld).includes(id)) return false;
  setListed(WORKSPACE_KEYS.applicationsDeleteHeld, id, false);
  return true;
}

function takeOverHeldDeletes(): void {
  for (const id of readIds(WORKSPACE_KEYS.applicationsDeleteHeld)) {
    const local = findLocal(id);
    if (local && isOnlyHere(local)) removeLocal(id);
    else setUnconfirmedDelete(id, true);
    setListed(WORKSPACE_KEYS.applicationsDeleteHeld, id, false);
  }
}

// The lists are cleared with the rest of what this browser holds, so nothing could finish them.
beforeSessionEnds(async () => {
  if (!hasActiveClientSession()) return;
  takeOverHeldDeletes();
  const unconfirmed = readIds(WORKSPACE_KEYS.applicationsDeleting).map(deleteOnServer);
  await Promise.allSettled([...unconfirmed, ...runningDeletes.values()]);
});

/* ── Reading and writing ────────────────────────────────────── */

/** The applications, with the `error` that made them the copy stored on this device. */
export async function loadJobApplications(): Promise<{ items: JobApplication[]; error: unknown }> {
  takeOverHeldDeletes();
  const deleting = readIds(WORKSPACE_KEYS.applicationsDeleting);
  let items: JobApplication[] | null = null;
  let error: unknown = null;

  const owner = createWorkOwner();
  if (hasActiveClientSession()) {
    try {
      const data = await apiClient<{ items: JobApplication[] }>('/applications', {
        cache: 'no-store',
      });
      if (Array.isArray(data.items) && owner.access() !== 'open') return { items: data.items, error };
      if (Array.isArray(data.items)) {
        // Not getLocalApplications(), which would add the samples.
        const stored = readScopedJson<unknown>(WORKSPACE_KEYS.applications, []);
        let onlyHere = Array.isArray(stored) ? (stored as JobApplication[]).filter(isOnlyHere) : [];
        if (!isGuestSession()) {
          // From when they were a guest.
          const isAuthorHere = () => owner.access() === 'open';
          const own = onlyHere.filter((item) => !isSampleApplication(item));
          onlyHere = await sendNewApplications(own, isAuthorHere);
          if (!isAuthorHere()) return { items: data.items, error };
        }
        const sent = new Set(onlyHere.map((item) => item.id));
        items = [...onlyHere.filter((item) => !isOnlyHere(item)), ...data.items.filter((item) => !sent.has(item.id))];
        items.push(...onlyHere.filter(isOnlyHere));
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
  const owner = createWorkOwner();
  // One key per user action: the 401 re-send and the transport retry reuse it.
  const idempotencyKey = crypto.randomUUID();
  const contacts = input.contacts ?? [];

  const send = async () => {
    const created = await apiClient<JobApplication>('/applications', {
      method: 'POST',
      headers: { 'Idempotency-Key': idempotencyKey },
      body: { ...withServerDocumentIds(input), contacts },
    });
    // Not in the part of whoever is here by now.
    if (owner.access() === 'open') {
      saveLocalApplications([created, ...getLocalApplications().filter((a) => a.id !== created.id)]);
    }
    return created;
  };

  await ensureSession();
  checkAuthor(owner);
  if (hasActiveClientSession()) {
    try {
      return await send();
    } catch (err) {
      const isExpiredGuest = err instanceof ApiError && err.status === 401 && owner.isGuest;
      if (!isExpiredGuest) throw err;
      await ensureSession();
      checkAuthor(owner);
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
    }).catch((err: unknown) => {
      // Deleted elsewhere. Another 404 means that the attached document is missing.
      if (err instanceof ApiError && err.status === 404 && err.code === 'NOT_FOUND') removeLocal(id);
      throw err;
    });
    saveLocalApplications(getLocalApplications().map((a) => (a.id === id ? updated : a)));
    return updated;
  }

  const updated: JobApplication = { ...local, ...patch, updatedAt: new Date().toISOString() };
  saveLocalApplications(getLocalApplications().map((a) => (a.id === id ? updated : a)));
  return updated;
}

/** Rejects when it may still be on the server and nothing will delete it there later. */
export async function deleteJobApplicationItem(id: string): Promise<void> {
  releaseApplicationDelete(id);
  const local = findLocal(id);
  if (local && isOnlyHere(local)) return removeLocal(id);

  if (!hasActiveClientSession()) {
    if (!local) throw new ApiError(401, 'SESSION_ENDED', 'The session of this application has ended');
    // The session is missing but not its data: the next load that has one finishes the delete.
    setUnconfirmedDelete(id, true);
    return removeLocal(id);
  }

  setUnconfirmedDelete(id, true);
  try {
    await deleteOnServer(id);
  } catch (err) {
    setUnconfirmedDelete(id, false);
    throw err;
  }
}
