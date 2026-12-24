import assert from 'node:assert/strict';
import * as nodeModule from 'node:module';
import { beforeEach, test } from 'node:test';

type Resolve = (specifier: string, context: unknown) => unknown;
/** Missing from the installed `@types/node`. */
const { registerHooks } = nodeModule as unknown as {
  registerHooks: (hooks: {
    resolve: (specifier: string, context: unknown, nextResolve: Resolve) => unknown;
  }) => void;
};

interface Cookie {
  value: string;
  maxAge?: number;
}

/** The browser's cookies, as `cookies()` of next/headers reads and writes them. */
const jar = new Map<string, Cookie>();
Object.assign(globalThis, {
  testCookies: {
    get: (name: string) => jar.get(name),
    set: (name: string, value: string, { maxAge }: { maxAge?: number }) => void jar.set(name, { value, maxAge }),
    delete: (key: string | { name: string }) => void jar.delete(typeof key === 'string' ? key : key.name),
  },
});

const STUBS: Record<string, string> = {
  'server-only': 'export {}',
  'next/headers': 'export const cookies = async () => globalThis.testCookies',
};
registerHooks({
  resolve: (specifier, context, nextResolve) =>
    specifier in STUBS
      ? { url: `data:text/javascript,${encodeURIComponent(STUBS[specifier])}`, shortCircuit: true }
      : nextResolve(specifier, context),
});

const { isSessionRemembered, setAuthCookies, updateSessionUser } = await import('../session.ts');

const AN = { id: 'an', username: 'an', name: 'An', email: 'an@example.com' };
const DAYS_30 = 60 * 60 * 24 * 30;
const shownUser = () => JSON.parse(jar.get('ezcv_user')!.value) as Record<string, unknown>;

beforeEach(() => jar.clear());

/** What the account page does with the tokens that replace this browser's old ones. */
const replaceTokens = async () =>
  setAuthCookies('access-2', 'refresh-2', AN, { rememberMe: await isSessionRemembered() });

test('"Remember me" stays on when the tokens are replaced', async () => {
  await setAuthCookies('access-1', 'refresh-1', AN, { rememberMe: true });
  await replaceTokens();
  assert.deepEqual(jar.get('refresh_token'), { value: 'refresh-2', maxAge: DAYS_30 });
  assert.equal(jar.get('access_token')?.maxAge, DAYS_30);
  assert.equal(await isSessionRemembered(), true);
  assert.equal(shownUser().rememberMe, true);
});

test('"Remember me" stays off when the tokens are replaced', async () => {
  await setAuthCookies('access-1', 'refresh-1', AN, { rememberMe: false });
  await replaceTokens();
  assert.deepEqual(jar.get('refresh_token'), { value: 'refresh-2', maxAge: undefined });
  assert.equal(jar.get('ezcv_user')?.maxAge, undefined);
  assert.equal(await isSessionRemembered(), false);
  assert.equal(shownUser().rememberMe, false);
});

test('a new name shows at once and leaves the session alone', async () => {
  for (const rememberMe of [true, false]) {
    await setAuthCookies('access-1', 'refresh-1', AN, { rememberMe });
    await updateSessionUser({ ...AN, name: 'An Mới' });
    assert.equal(shownUser().name, 'An Mới');
    assert.equal(shownUser().rememberMe, rememberMe);
    assert.equal(jar.get('ezcv_user')?.maxAge, rememberMe ? DAYS_30 : undefined);
    assert.equal(jar.get('access_token')?.value, 'access-1');
    assert.equal(jar.get('refresh_token')?.value, 'refresh-1');
  }
});

test('an answer about somebody else than who is signed in now changes nothing', async () => {
  await setAuthCookies('access-1', 'refresh-1', AN, { rememberMe: true });
  const before = new Map(jar);
  await updateSessionUser({ id: 'binh', name: 'Bình' });
  assert.deepEqual(jar, before);

  jar.clear();
  await updateSessionUser(AN);
  assert.equal(jar.size, 0);
});
