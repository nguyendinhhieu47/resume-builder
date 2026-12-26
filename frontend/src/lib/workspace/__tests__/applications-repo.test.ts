import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import * as nodeModule from 'node:module';
import path from 'node:path';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { pathToFileURL } from 'node:url';

import type { JobApplication } from '@/contracts/job-tracker.contract';

type Resolve = (specifier: string, context: { parentURL?: string }, next: Resolve) => unknown;
/** Not in the installed @types/node yet. */
const { registerHooks } = nodeModule as unknown as { registerHooks(hooks: { resolve: Resolve }): void };

const SRC = path.resolve(import.meta.dirname, '../../..');

// The repo imports as the app does: `@/…` and no file extensions.
registerHooks({
  resolve(specifier, context, next) {
    const base = specifier.startsWith('@/')
      ? path.join(SRC, specifier.slice(2))
      : specifier.startsWith('.') && context.parentURL?.startsWith('file:')
        ? path.join(path.dirname(new URL(context.parentURL).pathname.replace(/^\/(\w:)/, '$1')), specifier)
        : null;
    const file = base && [`${base}.ts`, path.join(base, 'index.ts')].find((candidate) => existsSync(candidate));
    return next(file ? pathToFileURL(file).href : specifier, context, next);
  },
});

const repo = await import('../applications-repo.ts');
const { endSession } = await import('../../auth/end-session.ts');

const KEY = 'ezcv_guest:applications_v1';
const GUEST = { id: 'g1', name: 'Guest', email: '', isAnonymous: true };

const input = {
  company: 'Shopee',
  position: 'Dev',
  status: 'saved' as const,
  contacts: [{ name: 'Chị Hoa', role: 'HR', email: 'hoa@example.com' }],
};
const stored = (id: string, extra: Record<string, unknown> = {}) =>
  ({ ...input, id, createdAt: 't', updatedAt: 't', ...extra }) as JobApplication;
/** As the server sends it: with the owner's id. */
const fromServer = (id: string, extra = {}) => stored(id, { userId: 'g1', ...extra });

interface Call {
  method: string;
  url: string;
  body: Record<string, unknown> | undefined;
  keepalive: boolean | undefined;
}

let calls: Call[];
let answer: (call: Call) => Response | Promise<Response>;
let storage: Map<string, string>;
let document: { cookie: string };

const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status });
const settle = () => new Promise((resolve) => setTimeout(resolve, 5));
const local = () => JSON.parse(storage.get(KEY) ?? '[]') as JobApplication[];
const signIn = () => {
  document.cookie = `ezcv_user=${encodeURIComponent(JSON.stringify(GUEST))}`;
};

const realFetch = globalThis.fetch;
const realWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');

beforeEach(() => {
  calls = [];
  storage = new Map();
  document = { cookie: '' };
  answer = () => json({}, 500);
  const localStorage = {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => void storage.set(key, value),
    removeItem: (key: string) => void storage.delete(key),
  };
  const session = new Map<string, string>();
  const sessionStorage = { ...localStorage, getItem: (key: string) => session.get(key) ?? null };
  Object.assign(globalThis, {
    window: { localStorage, sessionStorage, dispatchEvent: () => true },
    document,
    fetch: async (url: string, init: RequestInit = {}) => {
      const call: Call = {
        method: init.method ?? 'GET',
        url: String(url),
        body: typeof init.body === 'string' ? JSON.parse(init.body) : undefined,
        keepalive: init.keepalive,
      };
      calls.push(call);
      return answer(call);
    },
  });
});

afterEach(() => {
  globalThis.fetch = realFetch;
  if (realWindow) Object.defineProperty(globalThis, 'window', realWindow);
  else delete (globalThis as { window?: unknown }).window;
  delete (globalThis as { document?: unknown }).document;
});

describe('a guest who has no applications', () => {
  it('has none, and the first one made is the only one', async () => {
    assert.deepEqual(await repo.fetchJobApplications(), []);
    assert.equal(storage.get(KEY), undefined, 'nothing is stored in their name');
    const created = await repo.createJobApplication(input);
    assert.deepEqual(local().map((item) => item.id), [created.id]);
  });
});

describe('createJobApplication', () => {
  it('sends the contacts it was given', async () => {
    signIn();
    storage.set('ezcv_local_migrated_v1', 'g1');
    answer = (call) => json({ ...fromServer('s1'), ...call.body }, 201);
    const created = await repo.createJobApplication(input);
    assert.deepEqual(calls.at(-1)?.body?.contacts, input.contacts);
    assert.deepEqual(created.contacts, input.contacts);
  });

  it('keeps the contacts on this device when there is no server', async () => {
    const created = await repo.createJobApplication(input);
    assert.deepEqual(created.contacts, input.contacts);
    assert.deepEqual(local().find((item) => item.id === created.id)?.contacts, input.contacts);
  });

  it('has no contacts when none were given', async () => {
    const created = await repo.createJobApplication({ ...input, contacts: undefined });
    assert.deepEqual(created.contacts, []);
  });

  it('fails when the server does, instead of keeping a copy the next load would drop', async () => {
    signIn();
    storage.set('ezcv_local_migrated_v1', 'g1');
    storage.set(KEY, '[]');
    answer = () => json({ code: 'BOOM' }, 500);
    await assert.rejects(repo.createJobApplication(input));
    assert.deepEqual(local(), []);
  });
});

describe('updateJobApplicationItem', () => {
  it('fails when the server does and leaves the stored copy as it was', async () => {
    signIn();
    storage.set('ezcv_local_migrated_v1', 'g1');
    storage.set(KEY, JSON.stringify([fromServer('s1')]));
    await assert.rejects(repo.updateJobApplicationItem('s1', { status: 'offer' }));
    assert.equal(local()[0].status, 'saved');
  });

  it('sends an emptied text as empty, because the server reads null as "no change"', async () => {
    signIn();
    storage.set('ezcv_local_migrated_v1', 'g1');
    answer = () => json(fromServer('s1', { notes: '' }));
    await repo.updateJobApplicationItem('s1', { notes: null, salaryRange: null, jobUrl: null, company: 'VNG' });
    assert.deepEqual(calls.at(-1)?.body, { notes: '', salaryRange: '', jobUrl: '', company: 'VNG' });
  });

  it('changes an application that only this device has without asking the server', async () => {
    signIn();
    storage.set(KEY, JSON.stringify([stored('l1')]));
    const updated = await repo.updateJobApplicationItem('l1', { status: 'offer', notes: null });
    assert.equal(updated?.status, 'offer');
    assert.equal(local()[0].status, 'offer');
    assert.deepEqual(calls, []);
  });
});

describe('updateJobApplicationItem, for an application deleted elsewhere', () => {
  beforeEach(() => {
    signIn();
    storage.set('ezcv_local_migrated_v1', 'g1');
    storage.set(KEY, JSON.stringify([fromServer('s1'), fromServer('s2')]));
  });

  it('drops the copy on this device too', async () => {
    answer = () => json({ code: 'NOT_FOUND' }, 404);
    await assert.rejects(repo.updateJobApplicationItem('s1', { status: 'offer' }), { code: 'NOT_FOUND' });
    assert.deepEqual(local().map((item) => item.id), ['s2']);
  });

  it('keeps it when only the attached document is missing', async () => {
    answer = () => json({ code: 'DOCUMENT_NOT_FOUND' }, 404);
    await assert.rejects(repo.updateJobApplicationItem('s1', { resumeId: 'x' }));
    assert.equal(local().length, 2);
  });
});

describe('loadJobApplications', () => {
  it('keeps what only this device has beside the list of the server', async () => {
    signIn();
    storage.set(KEY, JSON.stringify([stored('l1'), fromServer('gone')]));
    answer = () => json({ items: [fromServer('s1')] });
    const { items, error } = await repo.loadJobApplications();
    assert.deepEqual(items.map((item) => item.id), ['s1', 'l1']);
    assert.equal(error, null);
    assert.deepEqual(local().map((item) => item.id), ['s1', 'l1']);
  });

  it('gives the stored copy and the reason when the server does not answer', async () => {
    signIn();
    storage.set(KEY, JSON.stringify([fromServer('s1')]));
    answer = () => json({ code: 'BOOM' }, 500);
    const { items, error } = await repo.loadJobApplications();
    assert.deepEqual(items.map((item) => item.id), ['s1']);
    assert.ok(error instanceof Error);
  });
});

describe('deleteJobApplicationItem', () => {
  beforeEach(() => {
    signIn();
    storage.set(KEY, JSON.stringify([fromServer('s1'), fromServer('s2'), stored('l1')]));
  });

  it('asks the server in a request that outlives the page, before it returns', () => {
    answer = () => json({ success: true });
    void repo.deleteJobApplicationItem('s1');
    assert.deepEqual(calls.map((call) => [call.method, call.url, call.keepalive]), [
      ['DELETE', '/api/v1/applications/s1', true],
    ]);
  });

  it('fails when the server does and keeps the stored copy', async () => {
    await assert.rejects(repo.deleteJobApplicationItem('s1'));
    assert.equal(local().length, 3);
    answer = () => json({ items: [fromServer('s1')] });
    assert.ok((await repo.loadJobApplications()).items.some((item) => item.id === 's1'));
  });

  it('is done when the server no longer has it', async () => {
    answer = () => json({ code: 'NOT_FOUND' }, 404);
    await repo.deleteJobApplicationItem('s1');
    assert.deepEqual(local().map((item) => item.id), ['s2', 'l1']);
  });

  it('deletes what only this device has without asking the server', async () => {
    await repo.deleteJobApplicationItem('l1');
    assert.deepEqual(calls, []);
    assert.deepEqual(local().map((item) => item.id), ['s1', 's2']);
  });

  it('does not bring back an item whose delete was cut off, and deletes it at the next load', async () => {
    // The page closed: the answer never arrived.
    let cutOff: (response: Response) => void = () => {};
    answer = () => new Promise((resolve) => (cutOff = resolve));
    const closed = repo.deleteJobApplicationItem('s1').catch(() => {});
    assert.ok(storage.get('ezcv_guest:applications_deleting_v1')?.includes('s1'));

    // The next page knows the item only from what was stored.
    const nextPage: string = '../applications-repo.ts?next-page';
    const reopened = (await import(nextPage)) as typeof repo;
    calls = [];
    answer = (call) =>
      call.method === 'DELETE' ? json({ success: true }) : json({ items: [fromServer('s1'), fromServer('s2')] });
    const { items } = await reopened.loadJobApplications();
    assert.deepEqual(items.map((item) => item.id), ['s2', 'l1']);
    await settle();
    assert.deepEqual(calls.map((call) => call.method), ['GET', 'DELETE']);
    assert.deepEqual(JSON.parse(storage.get('ezcv_guest:applications_deleting_v1') ?? '[]'), []);
    // The tests share the first page: let its request end.
    cutOff(json({}, 500));
    await closed;
  });

  it('hides an item whose delete is still running', async () => {
    let finish: (response: Response) => void = () => {};
    answer = (call) =>
      call.method === 'DELETE'
        ? new Promise((resolve) => (finish = resolve))
        : json({ items: [fromServer('s1'), fromServer('s2')] });
    const deleting = repo.deleteJobApplicationItem('s1');
    assert.deepEqual((await repo.loadJobApplications()).items.map((item) => item.id), ['s2', 'l1']);
    assert.equal(calls.filter((call) => call.method === 'DELETE').length, 1);
    finish(json({ success: true }));
    await deleting;
    assert.deepEqual(local().map((item) => item.id), ['s2', 'l1']);
  });

  it('does not claim to have deleted what it can no longer reach', async () => {
    // Signed out: the session and this device's copy are gone.
    document.cookie = '';
    storage.clear();
    await assert.rejects(repo.deleteJobApplicationItem('s1'), { status: 401 });
  });

  it('asks the server once for one item', async () => {
    answer = () => json({ success: true });
    await Promise.all([repo.deleteJobApplicationItem('s1'), repo.deleteJobApplicationItem('s1')]);
    assert.equal(calls.length, 1);
  });
});

describe('a delete that can still be undone when the page is hidden', () => {
  const HELD = 'ezcv_guest:applications_delete_held_v1';
  const nextPage = async (name: string) =>
    (await import(`../applications-repo.ts?${name}`)) as typeof repo;

  beforeEach(() => {
    signIn();
    storage.set(KEY, JSON.stringify([fromServer('s1'), fromServer('s2'), stored('l1')]));
    answer = (call) =>
      call.method === 'GET' ? json({ items: [fromServer('s1'), fromServer('s2')] }) : json({ success: true });
  });

  it('is finished by the next load when the tab was killed', async () => {
    assert.equal(repo.holdApplicationDelete('s1'), true);
    assert.equal(repo.holdApplicationDelete('l1'), true);
    assert.equal(calls.length, 0);

    const { items } = await (await nextPage('killed')).loadJobApplications();
    assert.deepEqual(items.map((item) => item.id), ['s2']);
    await settle();
    assert.deepEqual(calls.map((call) => `${call.method} ${call.url}`), [
      'GET /api/v1/applications',
      'DELETE /api/v1/applications/s1',
    ]);
    assert.deepEqual(local().map((item) => item.id), ['s2']);
    assert.deepEqual(JSON.parse(storage.get(HELD) ?? '[]'), []);
  });

  it('is forgotten when the person comes back in time', async () => {
    repo.holdApplicationDelete('s1');
    assert.equal(repo.releaseApplicationDelete('s1'), true);
    const { items } = await (await nextPage('back')).loadJobApplications();
    assert.deepEqual(items.map((item) => item.id), ['s1', 's2', 'l1']);
    await settle();
    assert.deepEqual(calls.map((call) => call.method), ['GET']);
  });

  it('cannot be taken back once another page has started on it', async () => {
    repo.holdApplicationDelete('s1');
    void (await nextPage('other-tab')).loadJobApplications();
    assert.equal(repo.releaseApplicationDelete('s1'), false);
    await settle();
    // Also when it is done.
    assert.equal(repo.releaseApplicationDelete('s1'), false);
  });

  it('is still ours when the note is gone but the item is not: another tab came back or undid it', () => {
    for (const id of ['s1', 'l1']) {
      repo.holdApplicationDelete(id);
      assert.equal(repo.releaseApplicationDelete(id), true);
      assert.equal(repo.releaseApplicationDelete(id), true);
    }
  });

  it('cannot be taken back while the delete of another tab is running, or when it is done', async () => {
    const other = await nextPage('other-tab-leaves');
    let finish = () => {};
    answer = () => new Promise((resolve) => (finish = () => resolve(json({ success: true }))));
    assert.equal(repo.isApplicationStored('s1'), true);
    const deleting = other.deleteJobApplicationItem('s1');
    assert.equal(repo.releaseApplicationDelete('s1'), false);
    await settle();
    finish();
    await deleting;
    assert.equal(repo.releaseApplicationDelete('s1'), false);

    // Without a server as well.
    await other.deleteJobApplicationItem('l1');
    assert.equal(repo.releaseApplicationDelete('l1'), false);
    assert.equal(calls.length, 1);
  });

  it('cannot be taken back when a third tab has written it down after the delete', async () => {
    const other = await nextPage('three-tabs');
    for (const id of ['s1', 'l1']) {
      await other.deleteJobApplicationItem(id);
      repo.holdApplicationDelete(id);
      assert.equal(repo.releaseApplicationDelete(id), false);
      assert.deepEqual(JSON.parse(storage.get(HELD) ?? '[]'), [], 'and the note is gone');
    }
    // Also while the delete is still running.
    answer = () => new Promise(() => {});
    void other.deleteJobApplicationItem('s2').catch(() => {});
    repo.holdApplicationDelete('s2');
    assert.equal(repo.releaseApplicationDelete('s2'), false);
  });

  it('is not taken for deleted when the session ended and took the server’s items off the list', async () => {
    const ACCOUNT = 'ezcv_user:ann:applications_v1';
    const signInAnn = () => {
      document.cookie = `ezcv_user=${encodeURIComponent(JSON.stringify({ id: 'ann', name: 'Ann', email: '', rememberMe: true }))}`;
    };
    signInAnn();
    const { createWorkOwner } = await import('../work-owner.ts');
    const ann = createWorkOwner();
    storage.set(ACCOUNT, JSON.stringify([fromServer('s1', { userId: 'ann' }), stored('l1')]));
    assert.equal(repo.isApplicationStored('s1', ann), true);
    document.cookie = '';
    // What `clearWorkspaceFor('expired')` leaves: only what the server does not have.
    storage.set(ACCOUNT, JSON.stringify([stored('l1')]));
    assert.equal(repo.releaseApplicationDelete('s1', ann), true);
  });

  it('that ends after the list was cleared does not write an empty one in its place', async () => {
    const other = await nextPage('late-answer');
    let finish = () => {};
    answer = () => new Promise((resolve) => (finish = () => resolve(json({ success: true }))));
    const deleting = other.deleteJobApplicationItem('s1');
    await settle();
    storage.delete(KEY);
    finish();
    await deleting;
    assert.equal(storage.get(KEY), undefined);
    assert.equal(repo.releaseApplicationDelete('s2'), true);
  });

  it('can be taken back when this browser never had room for the item', () => {
    // On the server and on the screen, but the list could not be stored.
    assert.equal(repo.isApplicationStored('s9'), false);
    assert.equal(repo.releaseApplicationDelete('s9', undefined, false), true);
    storage.delete(KEY);
    assert.equal(repo.isApplicationStored('s1'), false);
    assert.equal(repo.releaseApplicationDelete('s1', undefined, false), true);
  });

  it('can be taken back when the whole list was cleared, which a sign-out in another tab does', () => {
    assert.equal(repo.isApplicationStored('s1'), true);
    storage.delete(KEY);
    assert.equal(repo.releaseApplicationDelete('s1'), true);
  });

  it('says when it could not be written down', () => {
    window.localStorage.setItem = () => {
      throw new Error('full');
    };
    assert.equal(repo.holdApplicationDelete('s1'), false);
  });

  it('is carried out before the session ends', async () => {
    repo.holdApplicationDelete('s1');
    await endSession();
    // A set: each "page" loaded by the tests above asks as well.
    assert.deepEqual([...new Set(calls.map((call) => `${call.method} ${call.url}`))], [
      'DELETE /api/v1/applications/s1',
      'DELETE /api/auth/refresh',
    ]);
  });
});

describe('the end of the session', () => {
  it('waits for a delete that is already on its way', async () => {
    signIn();
    storage.set(KEY, JSON.stringify([fromServer('s1')]));
    const log: string[] = [];
    answer = async (call) => {
      const isSignOut = call.url === '/api/auth/refresh';
      if (!isSignOut) await settle();
      log.push(isSignOut ? 'sign out' : call.method);
      return json({ success: true });
    };
    const deleting = repo.deleteJobApplicationItem('s1');
    await endSession();
    await deleting;
    // The other "pages" of these tests ask as well; signing out comes once, after them all.
    assert.equal(log.indexOf('sign out'), log.length - 1);
    assert.ok(log.length > 1);
  });
});
