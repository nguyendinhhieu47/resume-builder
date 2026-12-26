import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { afterEach, test } from 'node:test';

import { createCjkFontLoader, resolveCjkPackAlias, type FontSource } from '../cjk-font-source.ts';

const FONT = new Uint8Array([0, 1, 0, 0, 7]);
const SOURCE: FontSource = {
  urls: ['https://first.test/f', 'https://second.test/f'],
  sha256: createHash('sha256').update(FONT).digest('hex'),
};
const loader = (timeoutMs?: number) =>
  createCjkFontLoader({ 'cjk-sc': SOURCE, 'cjk-tc': SOURCE, 'cjk-jp': SOURCE, 'cjk-kr': SOURCE }, timeoutMs);

const realFetch = globalThis.fetch;
afterEach(() => void (globalThis.fetch = realFetch));

/** Answers by host, and keeps what was asked. */
function answer(first: (init?: RequestInit) => Promise<Response>, second: () => Promise<Response>) {
  const asked: string[] = [];
  globalThis.fetch = (async (url: string, init?: RequestInit) => {
    asked.push(new URL(url).host);
    return url.startsWith('https://first') ? first(init) : second();
  }) as typeof fetch;
  return asked;
}
const good = async () => new Response(FONT);

test('those who ask at the same time share one download', async () => {
  const asked = answer(good, good);
  const load = loader();
  const [a, b] = await Promise.all([load('cjk-jp'), load('cjk-jp')]);
  assert.equal(a, b);
  assert.deepEqual(new Uint8Array(await load('cjk-jp')), FONT);
  assert.deepEqual(asked, ['first.test']);
});

test('the second source is asked after any failure of the first', async () => {
  const failures: Record<string, (init?: RequestInit) => Promise<Response>> = {
    'no connection': () => Promise.reject(new TypeError('fetch failed')),
    refused: async () => new Response('too large', { status: 403 }),
    'another file': async () => new Response(new Uint8Array([0, 1, 0, 0, 8])),
    'no answer': (init) => new Promise((_, reject) => init!.signal!.addEventListener('abort', () => reject(init!.signal!.reason))),
  };
  for (const [name, fail] of Object.entries(failures)) {
    const asked = answer(fail, good);
    // The timer of AbortSignal.timeout does not keep Node running by itself.
    const alive = setTimeout(() => {}, 5000);
    assert.deepEqual(new Uint8Array(await loader(50)('cjk-sc')), FONT, name);
    clearTimeout(alive);
    assert.deepEqual(asked, ['first.test', 'second.test'], name);
  }
});

test('a failure is not kept', async () => {
  const load = loader();
  const fail = async () => new Response('', { status: 500 });
  answer(fail, fail);
  await assert.rejects(load('cjk-kr'), /No source gave the font/);
  answer(good, good);
  assert.deepEqual(new Uint8Array(await load('cjk-kr')), FONT);
});

test('only the known packs have a font', () => {
  assert.equal(resolveCjkPackAlias('cjk-tc-bold'), 'cjk-tc');
  assert.equal(resolveCjkPackAlias('__proto__'), null);
  assert.equal(resolveCjkPackAlias('cjk'), null);
});
