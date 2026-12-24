/** A document server for tests of the real repository: ids, keys, versions, slugs and the guest limit. */

import type { StoredDocumentRecord } from '../types.ts';
import type { StubBrowser } from './stub-browser.ts';

type Body = Record<string, unknown>;
type Answer = { status: number; body?: unknown };
export type ServerDocument = StoredDocumentRecord & { userId: string };

export interface StubServer {
  docs: Map<string, ServerDocument>;
  applications: Array<{ id: string; userId: string } & Record<string, unknown>>;
  /** Refuses or drops a request before it is handled. Throw for a network failure. */
  before: ((method: string, path: string) => Answer | void) | null;
  /** Drops the answer of a request the server has handled. */
  loseAnswer: ((method: string, path: string) => boolean) | null;
  /** Of `userId`, not in the trash. */
  active: (userId: string) => ServerDocument[];
  signIn: StubBrowser['signIn'];
  /** What signing in with "keep it" does: the documents and applications of one become the other's. */
  merge: (fromId: string, toId: string) => void;
  /** The server keeps the answers to keys for a day. */
  forgetKeys: () => void;
}

export const offline = (): never => {
  throw new TypeError('Failed to fetch');
};

const refuse = (status: number, code: string): Answer => ({ status, body: { code } });

export function stubServer(browser: StubBrowser): StubServer {
  const docs = new Map<string, ServerDocument>();
  const answers = new Map<string, { sent: string; answer: Answer }>();
  let user: { id: string; isAnonymous?: boolean } | null = null;
  let count = 0;
  let clock = Date.parse('2026-12-25T00:00:00.000Z');
  const now = () => new Date((clock += 1000)).toISOString();

  /** One of a kind per user, in the trash too. */
  const isTaken = (userId: string, slug: unknown) =>
    [...docs.values()].some((doc) => doc.userId === userId && doc.slug === slug);
  const newSlug = () => `slug-${++count}`;

  const server: StubServer = {
    docs,
    applications: [],
    before: null,
    loseAnswer: null,
    active: (userId) => [...docs.values()].filter((doc) => doc.userId === userId && !doc.deletedAt),
    signIn: (next) => {
      user = next;
      browser.signIn(next);
    },
    merge: (fromId, toId) => {
      for (const doc of [...docs.values()].filter((item) => item.userId === fromId)) {
        const slug = isTaken(toId, doc.slug) ? newSlug() : doc.slug;
        docs.set(doc.id, { ...doc, userId: toId, slug, updatedAt: now() });
      }
      for (const item of server.applications) if (item.userId === fromId) item.userId = toId;
    },
    forgetKeys: () => answers.clear(),
  };

  const isFull = () => Boolean(user?.isAnonymous) && server.active(user!.id).length >= 5;
  const put = (id: string, change: Partial<ServerDocument>): Answer => {
    const doc = { ...docs.get(id)!, ...change, updatedAt: now() };
    docs.set(id, doc);
    return { status: 200, body: doc };
  };
  const create = (body: Body): Answer => {
    if (isFull()) return refuse(403, 'GUEST_QUOTA_EXCEEDED');
    const linked = body.linkedResumeId as string | null | undefined;
    if (linked && docs.get(linked)?.userId !== user!.id) return refuse(404, 'LINKED_RESUME_NOT_FOUND');
    if (body.slug && isTaken(user!.id, body.slug)) return refuse(409, 'SLUG_TAKEN');
    const id = `srv-${++count}`;
    const createdAt = now();
    const slug = body.slug || newSlug();
    const doc = { status: 'draft', atsScore: null, isPublic: false, ...body, slug, id, userId: user!.id, createdAt, updatedAt: createdAt };
    docs.set(id, doc as unknown as ServerDocument);
    return { status: 201, body: doc };
  };

  const handle = (method: string, path: string, body: Body): Answer => {
    if (path === '/api/auth/guest') {
      const id = `guest-${++count}`;
      server.signIn({ id, isAnonymous: true });
      return { status: 201, body: { user: { id } } };
    }
    if (path === '/api/auth/refresh') {
      server.signIn(null);
      return refuse(401, 'REFRESH_EXPIRED');
    }
    if (!user) return refuse(401, 'UNAUTHORIZED');
    if (path === '/api/v1/applications') {
      const mine = server.applications.filter((item) => item.userId === user!.id);
      if (method === 'GET') return { status: 200, body: { items: mine } };
      if (body.resumeId && !docs.has(body.resumeId as string)) return refuse(404, 'RESUME_NOT_FOUND');
      const createdAt = now();
      const item = { ...body, id: `app-${++count}`, userId: user.id, createdAt, updatedAt: createdAt };
      server.applications.push(item);
      return { status: 201, body: item };
    }
    const applicationId = /^\/api\/v1\/applications\/([^/?]+)$/.exec(path)?.[1];
    if (applicationId) {
      const index = server.applications.findIndex((item) => item.id === applicationId && item.userId === user!.id);
      if (index < 0) return refuse(404, 'NOT_FOUND');
      if (method === 'DELETE') return { status: 200, body: server.applications.splice(index, 1)[0] };
      server.applications[index] = { ...server.applications[index], ...body, updatedAt: now() };
      return { status: 200, body: server.applications[index] };
    }
    const [, , , , id, action] = path.split('?')[0].split('/');
    if (!id) {
      if (method === 'POST') return create(body);
      const isTrash = path.includes('trash=true');
      const items = [...docs.values()].filter((doc) => doc.userId === user!.id && Boolean(doc.deletedAt) === isTrash);
      return { status: 200, body: { items } };
    }
    const doc = docs.get(id);
    if (doc?.userId !== user.id) return refuse(404, 'NOT_FOUND');
    if (method === 'GET') return { status: 200, body: doc };
    if (method === 'DELETE') return put(id, { deletedAt: now() });
    if (action === 'restore') return isFull() ? refuse(403, 'GUEST_QUOTA_EXCEEDED') : put(id, { deletedAt: null });
    if (action === 'duplicate') return create({ ...doc, slug: '', title: `${doc.title} (Copy)` });
    const { expectedUpdatedAt, ...change } = body;
    if (expectedUpdatedAt && expectedUpdatedAt !== doc.updatedAt) return refuse(409, 'CONFLICT');
    return put(id, change);
  };

  browser.respond = (method, path, body, key) => {
    const early = server.before?.(method, path);
    if (early) return early;
    const sent = JSON.stringify([path, body]);
    // Each user has their own keys.
    const answerKey = key && `${user?.id}:${key}`;
    const known = answerKey ? answers.get(answerKey) : undefined;
    if (known && known.sent !== sent) return refuse(422, 'IDEMPOTENCY_KEY_REUSED');
    const answer = known?.answer ?? handle(method, path, body);
    if (answerKey && answer.status < 500) answers.set(answerKey, { sent, answer });
    if (server.loseAnswer?.(method, path)) offline();
    return answer;
  };
  return server;
}
