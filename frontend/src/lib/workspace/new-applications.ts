/**
 * @file new-applications.ts
 * @description Sends the job applications a guest made without a connection, once they have an
 * account. Like a document, one is written down with what is sent: an answer can be lost, and the
 * person can edit it before it is asked for again.
 */

import type { JobApplication } from '@/contracts/job-tracker.contract';
import { ApiError, apiClient } from '@/lib/api-client';
import { canonicalJson } from '@/lib/payload-fingerprint';
import { resolveMigratedDocumentId } from './document-moves';
import { getLocalDocuments } from './local-documents';
import { isOnlyHere, isUnanswered, sendNewDocument } from './new-documents';
import { readScopeJson, writeScopeRaw } from './scope-storage';
import { WORKSPACE_KEYS } from './storage';
import type { WorkOwner } from './work-owner';

type Body = Omit<JobApplication, 'id' | 'createdAt' | 'updatedAt'>;

/** An application the server does not have, or does not have as it is here. */
export interface NewApplication extends JobApplication {
  create?: {
    key: string;
    /** What was sent under the key; missing once the server has refused it. */
    body?: Body;
    /** The server's id, once it is known to have taken that. */
    id?: string;
  };
}

/** The id the server knows an attached document by. Rejects while the server does not have it. */
async function serverIdOf(id: string | null | undefined): Promise<string | null> {
  if (!id) return null;
  const docId = resolveMigratedDocumentId(id);
  const local = getLocalDocuments().find((doc) => doc.id === docId);
  if (!local || !isOnlyHere(local)) return docId;
  return (await sendNewDocument(docId))?.to ?? null;
}

async function bodyOf(item: NewApplication): Promise<Body> {
  const { id: _id, createdAt: _created, updatedAt: _updated, create: _create, ...rest } = item;
  void [_id, _created, _updated, _create];
  return { ...rest, resumeId: await serverIdOf(item.resumeId), coverLetterId: await serverIdOf(item.coverLetterId) };
}

const DATES: readonly (keyof Body)[] = ['appliedAt', 'followUpAt'];

/** The server returns no value for a text that was sent empty, and writes the same time its own way. */
function isSame(key: keyof Body, a: unknown, b: unknown): boolean {
  if (DATES.includes(key) && a && b && Date.parse(String(a)) === Date.parse(String(b))) return true;
  return canonicalJson(a || null) === canonicalJson(b || null);
}
const fieldsOf = (body: Body) => Object.keys(body) as (keyof Body)[];

const CLEARABLE_TEXTS = ['jobUrl', 'jobDescription', 'salaryRange', 'notes'] as const;

/** The server reads null as "no change", so a text the person emptied goes as ''. */
export function withEmptyTexts(patch: Partial<JobApplication>): Partial<JobApplication> {
  const next = { ...patch };
  for (const key of CLEARABLE_TEXTS) if (next[key] === null) next[key] = '';
  return next;
}

/** What `now` says otherwise than `sent`; a field that is missing by now was emptied. */
function difference(sent: Body, now: Body): Partial<JobApplication> | null {
  const changed = [...new Set([...fieldsOf(sent), ...fieldsOf(now)])].filter((key) => !isSame(key, sent[key], now[key]));
  if (changed.length === 0) return null;
  return withEmptyTexts(Object.fromEntries(changed.map((key) => [key, now[key] ?? null])));
}

function readStored(owner: WorkOwner): NewApplication[] {
  const stored = readScopeJson<unknown>(owner.scope(), WORKSPACE_KEYS.applications, []);
  return Array.isArray(stored) ? (stored as NewApplication[]) : [];
}

function remember(id: string, create: NewApplication['create'], owner: WorkOwner): void {
  const items = readStored(owner).map((item) => (item.id === id ? { ...item, create } : item));
  writeScopeRaw(owner.scope(), WORKSPACE_KEYS.applications, JSON.stringify(items));
}

const isGone = (error: unknown) => error instanceof ApiError && error.status === 404;

/** Creates it, or finds the one an earlier request has made. */
async function createOnServer(
  item: NewApplication,
  serverItems: JobApplication[],
  owner: WorkOwner
): Promise<{ record: JobApplication; sent: Body }> {
  const post = async (key: string, body: Body) => {
    remember(item.id, { key, body }, owner);
    try {
      const headers = { 'Idempotency-Key': key };
      const record = await apiClient<JobApplication>('/applications', { method: 'POST', headers, body });
      return { record, sent: body };
    } catch (error) {
      // The server keeps a refusal under its key, so the next try needs another one.
      if (!isUnanswered(error)) remember(item.id, { key: crypto.randomUUID() }, owner);
      throw error;
    }
  };

  const { create } = item;
  const earlier = create?.body;
  if (earlier) {
    const wasMade = (other: JobApplication) => fieldsOf(earlier).every((key) => isSame(key, earlier[key], other[key]));
    // The key may be another account's or too old by now.
    const record = serverItems.find((other) => (create.id ? other.id === create.id : wasMade(other)));
    if (record) return { record, sent: earlier };
  }
  // One that was there and is gone is made again, with what was edited here since.
  const isDeleted = Boolean(create?.id);
  const key = isDeleted ? crypto.randomUUID() : (create?.key ?? item.id);
  const body = (!isDeleted && earlier) || (await bodyOf(item));
  try {
    return await post(key, body);
  } catch (error) {
    // An attached document is gone; the application matters more than the link.
    if (!isGone(error) || !(body.resumeId || body.coverLetterId)) throw error;
    return post(`${key}:unlinked`, { ...body, resumeId: null, coverLetterId: null });
  }
}

async function send(item: NewApplication, serverItems: JobApplication[], owner: WorkOwner): Promise<JobApplication | null> {
  const { record, sent } = await createOnServer(item, serverItems, owner);
  if (owner.access() !== 'open') return null;
  remember(item.id, { key: item.create?.key ?? item.id, body: sent, id: record.id }, owner);

  // Edited since it was first sent, or on its way.
  const now = readStored(owner).find((stored) => stored.id === item.id);
  const body = now && (await bodyOf(now));
  // Links the server refused above are not asked for again.
  const isUnlinked = Boolean(item.resumeId || item.coverLetterId) && !sent.resumeId && !sent.coverLetterId;
  const patch = body && difference(sent, isUnlinked ? { ...body, resumeId: null, coverLetterId: null } : body);
  if (!patch) return record;
  return apiClient<JobApplication>(`/applications/${encodeURIComponent(record.id)}`, { method: 'PATCH', body: patch });
}

/**
 * Sends them one after the other, given what the server listed. Returns the server's record of
 * each one it has by now, by the id it had here. The others stay as they are stored.
 */
export async function sendNewApplications(
  items: NewApplication[],
  serverItems: JobApplication[],
  owner: WorkOwner
): Promise<Map<string, JobApplication>> {
  const taken = new Map<string, JobApplication>();
  for (const item of items) {
    if (owner.access() !== 'open') break;
    try {
      const isFree = ({ id }: JobApplication) => ![...taken.values()].some((record) => record.id === id);
      const record = await send(item, serverItems.filter(isFree), owner);
      if (record) taken.set(item.id, record);
    } catch (error) {
      // It stays here. The next one would fare no better without an answer or a session.
      if (isUnanswered(error) || (error as ApiError).status === 401) break;
    }
  }
  return taken;
}
