import type { JobApplication, JobContact } from '@/contracts/job-tracker.contract';
import { ApiError, apiClient } from '@/lib/api-client';
import { beforeSessionEnds } from '@/lib/auth/end-session';
import { ensureSession } from '@/lib/auth/ensure-session';
import { resolveMigratedDocumentId } from './document-moves';
import { sendNewApplications, withEmptyTexts, type NewApplication } from './new-applications';
import { isSampleApplication, SEED_APPLICATIONS } from './seed-data';
import { readScopeJson, readScopeRaw, writeScopeRaw } from './scope-storage';
import { getWorkspaceScope, WORKSPACE_KEYS, type WorkspaceScope } from './storage';
import { hasActiveClientSession, isGuestSession } from './types';
import { checkAuthor, createWorkOwner, type WorkOwner } from './work-owner';

/** Not getLocalApplications(), which would add the samples. */
function readStored(scope: WorkspaceScope): NewApplication[] {
  const stored = readScopeJson<unknown>(scope, WORKSPACE_KEYS.applications, []);
  return Array.isArray(stored) ? (stored as NewApplication[]) : [];
}

/** Without a `scope`, those of whoever is here now. A guest who has none gets the samples. */
export function getLocalApplications(scope: WorkspaceScope = getWorkspaceScope()): JobApplication[] {
  if (typeof window === 'undefined') return [];
  if (scope.kind === 'user' || readScopeRaw(scope, WORKSPACE_KEYS.applications)) return readStored(scope);
  saveLocalApplications(SEED_APPLICATIONS, scope);
  return SEED_APPLICATIONS;
}

export function saveLocalApplications(items: JobApplication[], scope: WorkspaceScope = getWorkspaceScope()): void {
  writeScopeRaw(scope, WORKSPACE_KEYS.applications, JSON.stringify(items));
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

function findLocal(id: string, scope: WorkspaceScope): NewApplication | undefined {
  return getLocalApplications(scope).find((item) => item.id === id);
}

/** Not when the list was cleared meanwhile: an empty one would say that all the others are gone. */
function changeLocal(scope: WorkspaceScope, change: (items: JobApplication[]) => JobApplication[]): void {
  if (readScopeRaw(scope, WORKSPACE_KEYS.applications) === null) return;
  saveLocalApplications(change(readStored(scope)), scope);
}

const removeLocal = (id: string, scope: WorkspaceScope): void =>
  changeLocal(scope, (items) => items.filter((item) => item.id !== id));

/* ── Deletes that have not been confirmed ─────────────────────
   Written down before the request leaves: when the page closes and the request then fails (an
   expired token cannot be renewed any more), the next load finishes the delete. */

type DeleteList = typeof WORKSPACE_KEYS.applicationsDeleting | typeof WORKSPACE_KEYS.applicationsDeleteHeld;

function readIds(list: DeleteList, scope: WorkspaceScope): string[] {
  const ids = readScopeJson<unknown>(scope, list, []);
  return Array.isArray(ids) ? ids.filter((id) => typeof id === 'string') : [];
}

function setListed(list: DeleteList, id: string, isListed: boolean, scope: WorkspaceScope): boolean {
  const others = readIds(list, scope).filter((other) => other !== id);
  return writeScopeRaw(scope, list, JSON.stringify(isListed ? [...others, id] : others));
}

const setUnconfirmedDelete = (id: string, isUnconfirmed: boolean, scope: WorkspaceScope) =>
  setListed(WORKSPACE_KEYS.applicationsDeleting, id, isUnconfirmed, scope);

const runningDeletes = new Map<string, Promise<void>>();

function deleteOnServer(id: string, owner: WorkOwner): Promise<void> {
  const running = runningDeletes.get(id);
  if (running) return running;
  const request = requestDelete(id, owner).finally(() => runningDeletes.delete(id));
  runningDeletes.set(id, request);
  return request;
}

async function requestDelete(id: string, owner: WorkOwner): Promise<void> {
  checkAuthor(owner);
  try {
    // Not after an `await`, and `keepalive`: this also runs while the page is closing.
    await apiClient(`/applications/${encodeURIComponent(id)}`, { method: 'DELETE', keepalive: true });
  } catch (err) {
    // Somebody else's answer says nothing about it.
    checkAuthor(owner);
    // Someone else deleted it first.
    if (!(err instanceof ApiError && err.status === 404)) throw err;
  }
  const scope = owner.scope();
  removeLocal(id, scope);
  setUnconfirmedDelete(id, false, scope);
}

function finishUnconfirmedDeletes(serverItems: JobApplication[], owner: WorkOwner): void {
  const scope = owner.scope();
  for (const id of readIds(WORKSPACE_KEYS.applicationsDeleting, scope)) {
    if (runningDeletes.has(id)) continue;
    if (serverItems.some((item) => item.id === id)) {
      // Still written down when this fails; the next load tries again.
      void deleteOnServer(id, owner).catch(() => {});
    } else {
      setUnconfirmedDelete(id, false, scope);
    }
  }
}

/* ── Deletes that can still be undone, of a hidden page ───────
   The page may be killed without notice. Whoever loads the list next finishes them. */

/** False when it could not be written down. */
export function holdApplicationDelete(id: string, owner: WorkOwner = createWorkOwner()): boolean {
  return setListed(WORKSPACE_KEYS.applicationsDeleteHeld, id, true, owner.scope());
}

/** Not when there was no room for the list, though the server and the page have the item. */
export function isApplicationStored(id: string, owner: WorkOwner = createWorkOwner()): boolean {
  return readStored(owner.scope()).some((item) => item.id === id);
}

/**
 * False when another page is deleting it or has done so; it can no longer be undone then. Two tabs
 * that delete the same item share the note, so the note says nothing about that: the item is gone
 * when it `wasStored` before and the list has lost it. The end of the session takes the list away,
 * or what of it the server has.
 */
export function releaseApplicationDelete(
  id: string,
  owner: WorkOwner = createWorkOwner(),
  wasStored = true
): boolean {
  const scope = owner.scope();
  if (readIds(WORKSPACE_KEYS.applicationsDeleteHeld, scope).includes(id)) {
    setListed(WORKSPACE_KEYS.applicationsDeleteHeld, id, false, scope);
  }
  if (readIds(WORKSPACE_KEYS.applicationsDeleting, scope).includes(id)) return false;
  const hasList = owner.access() === 'open' && readScopeRaw(scope, WORKSPACE_KEYS.applications) !== null;
  return !(wasStored && hasList && !isApplicationStored(id, owner));
}

function takeOverHeldDeletes(scope: WorkspaceScope): void {
  for (const id of readIds(WORKSPACE_KEYS.applicationsDeleteHeld, scope)) {
    const local = findLocal(id, scope);
    if (local && isOnlyHere(local)) removeLocal(id, scope);
    else setUnconfirmedDelete(id, true, scope);
    setListed(WORKSPACE_KEYS.applicationsDeleteHeld, id, false, scope);
  }
}

// The lists are cleared with the rest of what this browser holds, so nothing could finish them.
beforeSessionEnds(async () => {
  if (!hasActiveClientSession()) return;
  const owner = createWorkOwner();
  takeOverHeldDeletes(owner.scope());
  const unconfirmed = readIds(WORKSPACE_KEYS.applicationsDeleting, owner.scope()).map((id) => deleteOnServer(id, owner));
  await Promise.allSettled([...unconfirmed, ...runningDeletes.values()]);
});

/* ── Reading and writing ────────────────────────────────────── */

/** The applications, with the `error` that made them the copy stored on this device. */
export async function loadJobApplications(
  owner: WorkOwner = createWorkOwner()
): Promise<{ items: JobApplication[]; error: unknown }> {
  takeOverHeldDeletes(owner.scope());
  const deleting = readIds(WORKSPACE_KEYS.applicationsDeleting, owner.scope());
  let items: JobApplication[] | null = null;
  let error: unknown = null;

  if (hasActiveClientSession()) {
    try {
      const data = await apiClient<{ items: JobApplication[] }>('/applications', {
        cache: 'no-store',
      });
      if (Array.isArray(data.items) && owner.access() !== 'open') return { items: data.items, error };
      if (Array.isArray(data.items)) {
        const readOnlyHere = () => readStored(owner.scope()).filter(isOnlyHere);
        let taken = new Map<string, JobApplication>();
        if (!isGuestSession()) {
          // From when they were a guest.
          const own = readOnlyHere().filter((item) => !isSampleApplication(item));
          taken = await sendNewApplications(own, data.items, owner);
          if (owner.access() !== 'open') return { items: data.items, error };
        }
        const onlyHere = readOnlyHere().filter((item) => !taken.has(item.id));
        // The server's copy of one that is here too, with an edit it does not have.
        const here = new Set(onlyHere.map((item) => item.create?.id));
        const sent = new Set([...taken.values()].map((item) => item.id));
        const others = data.items.filter((item) => !sent.has(item.id) && !here.has(item.id));
        items = [...taken.values(), ...others, ...onlyHere];
        saveLocalApplications(items, owner.scope());
        finishUnconfirmedDeletes(data.items, owner);
      }
    } catch (err) {
      error = err;
    }
  }

  items ??= getLocalApplications(owner.scope());
  return { items: items.filter((item) => !deleting.includes(item.id)), error };
}

export async function fetchJobApplications(): Promise<JobApplication[]> {
  return (await loadJobApplications()).items;
}

/**
 * Rejects when there is a server session and the server did not store it. Like the other changes,
 * it is made for the `owner` of the open list and never as whoever has signed in since.
 */
export async function createJobApplication(
  input: NewJobApplication,
  owner: WorkOwner = createWorkOwner()
): Promise<JobApplication> {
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

  checkAuthor(owner);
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

/** Rejects when the server did not store it; null when there is nothing to change. */
export async function updateJobApplicationItem(
  id: string,
  patch: Partial<JobApplication>,
  owner: WorkOwner = createWorkOwner()
): Promise<JobApplication | null> {
  const store = (updated: JobApplication) => {
    changeLocal(owner.scope(), (items) => items.map((item) => (item.id === id ? updated : item)));
    return updated;
  };

  checkAuthor(owner);
  const local = findLocal(id, owner.scope());
  if (local && isOnlyHere(local)) return store({ ...local, ...patch, updatedAt: new Date().toISOString() });

  await ensureSession();
  checkAuthor(owner);
  if (!hasActiveClientSession()) return null;
  try {
    return store(
      await apiClient<JobApplication>(`/applications/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: withEmptyTexts(withServerDocumentIds(patch)),
      })
    );
  } catch (err) {
    // Somebody else's 404 says nothing about it.
    checkAuthor(owner);
    // Deleted elsewhere. Another 404 means that the attached document is missing.
    if (err instanceof ApiError && err.status === 404 && err.code === 'NOT_FOUND') removeLocal(id, owner.scope());
    throw err;
  }
}

/** Rejects when it may still be on the server and nothing will delete it there later. */
export async function deleteJobApplicationItem(id: string, owner: WorkOwner = createWorkOwner()): Promise<void> {
  releaseApplicationDelete(id, owner);
  const scope = owner.scope();
  const local = findLocal(id, scope);
  if (local && isOnlyHere(local)) {
    // The next load deletes the server's copy of it.
    if (local.create?.id) setUnconfirmedDelete(local.create.id, true, scope);
    return removeLocal(id, scope);
  }

  if (owner.access() !== 'open' || !hasActiveClientSession()) {
    // The next load of its author finishes the delete. A guest without a session has no way back.
    const isWritten = (local || !owner.isGuest) && setUnconfirmedDelete(id, true, scope);
    if (!isWritten) throw new ApiError(401, 'SESSION_ENDED', 'The session of this application has ended');
    return removeLocal(id, scope);
  }

  setUnconfirmedDelete(id, true, scope);
  try {
    await deleteOnServer(id, owner);
  } catch (err) {
    // Written down for when the author is back.
    if (owner.access() !== 'open') return;
    setUnconfirmedDelete(id, false, scope);
    throw err;
  }
}
