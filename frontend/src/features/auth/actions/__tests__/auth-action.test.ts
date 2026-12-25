import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as nodeModule from 'node:module';
import path from 'node:path';
import { afterEach, test } from 'node:test';
import { pathToFileURL } from 'node:url';

import { SUPPORTED_LOCALES } from '../../../../i18n/locales.ts';
import { authErrorKey } from '../../lib/auth-form.ts';

type Resolve = (specifier: string, context: unknown) => unknown;
/** Missing from the installed `@types/node`. */
const { registerHooks } = nodeModule as unknown as {
  registerHooks: (hooks: {
    resolve: (specifier: string, context: unknown, nextResolve: Resolve) => unknown;
  }) => void;
};

const src = path.resolve(import.meta.dirname, '../../../..');
const STUBS: Record<string, string> = {
  'server-only': 'export {}',
  'next/headers':
    'export const cookies = async () => ({ has: () => false, get: () => undefined, set() {}, delete() {} });' +
    'export const headers = async () => new Headers()',
  'next/navigation': 'export const redirect = (to) => { throw new Error(`redirect ${to}`) }',
  'next-intl/server': 'export const getLocale = async () => "vi"',
  '@/mocks': 'export const loadMockAuth = async () => { throw new Error("no mocks here") }',
};
registerHooks({
  resolve: (specifier, context, nextResolve) => {
    if (specifier in STUBS) {
      return { url: `data:text/javascript,${encodeURIComponent(STUBS[specifier])}`, shortCircuit: true };
    }
    if (/^\.\.?\//.test(specifier) && !/\.\w+$/.test(specifier)) return nextResolve(`${specifier}.ts`, context);
    if (!specifier.startsWith('@/')) return nextResolve(specifier, context);
    return nextResolve(pathToFileURL(path.join(src, `${specifier.slice(2)}.ts`)).href, context);
  },
});
const { loginAction, registerAction } = await import('../auth.action.ts');

const realFetch = globalThis.fetch;
const realTimeout = AbortSignal.timeout;
afterEach(() => {
  globalThis.fetch = realFetch;
  AbortSignal.timeout = realTimeout;
});

const login = () => loginAction({ email: 'an@example.com', password: 'long-password' });
const register = () => registerAction({ name: 'An', email: 'an@example.com', password: 'long-password' });

const shown = async (act: () => Promise<{ error?: string }>, fallback: 'signInFailed' | 'registrationFailed') =>
  authErrorKey((await act()).error, fallback);

test('both stop waiting after the same time as the account actions', async () => {
  const waited: number[] = [];
  AbortSignal.timeout = (ms) => {
    waited.push(ms);
    return AbortSignal.abort(new DOMException('too slow', 'TimeoutError'));
  };
  globalThis.fetch = async (_url, init) => {
    init?.signal?.throwIfAborted();
    throw new Error('sent without a time limit');
  };
  assert.equal(await shown(login, 'signInFailed'), 'serviceUnavailable');
  assert.equal(await shown(register, 'registrationFailed'), 'registrationUnanswered');
  assert.deepEqual(waited, [20_000, 20_000]);
});

test('a registration whose answer is lost, cut off or a gateway’s never reads as failed', async () => {
  const answers: Record<string, () => Promise<Response>> = {
    lost: async () => Promise.reject(new TypeError('fetch failed')),
    gateway: async () => new Response('<html>', { status: 504 }),
    'not what we expect': async () => Response.json({ accessToken: 'x' }, { status: 201 }),
  };
  for (const [name, answer] of Object.entries(answers)) {
    globalThis.fetch = answer;
    assert.equal(await shown(register, 'registrationFailed'), 'registrationUnanswered', name);
  }
  // A refusal is an answer.
  globalThis.fetch = async () => Response.json({ message: 'Email already registered' }, { status: 409 });
  assert.equal(await shown(register, 'registrationFailed'), 'emailTaken');
});

test('a name is measured and sent without the spaces around it', async () => {
  const sent: string[] = [];
  globalThis.fetch = async (_url, init) => {
    sent.push((JSON.parse(String(init?.body)) as { name: string }).name);
    return Response.json({ message: 'Email already registered' }, { status: 409 });
  };
  const name = 'ậ'.repeat(100);
  const result = await registerAction({ name: `  ${name}  `, email: 'an@example.com', password: 'long-password' });
  assert.equal(result.error, 'Email already registered');
  assert.deepEqual(sent, [name]);
});

test('the text for it exists in all six locales', () => {
  for (const locale of SUPPORTED_LOCALES) {
    const file = path.join(src, `i18n/messages/${locale}/workspace.json`);
    const { auth } = JSON.parse(fs.readFileSync(file, 'utf8')) as { auth: Record<string, unknown> };
    assert.equal(typeof auth.registrationUnanswered, 'string', locale);
  }
});
