import assert from 'node:assert/strict';
import test from 'node:test';
import { deflateRawSync, deflateSync } from 'node:zlib';

import { inflate } from '../inflate.ts';

const text = new TextEncoder().encode('{"content":{}}'.repeat(5000));

test('gives back what was compressed, in both formats', async () => {
  assert.deepEqual(await inflate(deflateSync(text), 'deflate'), text);
  assert.deepEqual(await inflate(deflateRawSync(text), 'deflate-raw'), text);
});

test('stops at the limit, however small the file is', async () => {
  const bomb = deflateRawSync(new Uint8Array(20_000_000));
  assert.ok(bomb.byteLength < 30_000);
  await assert.rejects(inflate(bomb, 'deflate-raw', 1_000_000), /more than/);
  assert.equal((await inflate(deflateRawSync(new Uint8Array(1_000_000)), 'deflate-raw', 1_000_000)).byteLength, 1_000_000);
});

test('broken data is an error the caller gets', async () => {
  await assert.rejects(inflate(new Uint8Array([1, 2, 3, 4]), 'deflate'));
});
