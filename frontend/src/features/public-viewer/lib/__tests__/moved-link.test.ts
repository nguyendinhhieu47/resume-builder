import assert from 'node:assert/strict';
import test from 'node:test';

import { ApiError } from '../../../../lib/api-client.ts';
import { createMoveMemory, movedLink } from '../moved-link.ts';

const moved = (username: unknown, status = 404, code = 'USERNAME_CHANGED') =>
  new ApiError(status, code, 'x', { code, username });
const here = { pathname: '/r/lan/my-cv', search: '?lang=en&x=1', hash: '#skills' };

test('the new address keeps the slug, the query and the hash', () => {
  assert.equal(movedLink(moved('lan-nguyen'), here), '/r/lan-nguyen/my-cv?lang=en&x=1#skills');
  assert.equal(
    movedLink(moved('lan-nguyen'), { pathname: '/r/lan/cv%20a', search: '', hash: '' }),
    '/r/lan-nguyen/cv%20a',
  );
});

test('nothing that is not a username goes into the address', () => {
  for (const username of ['', 'Lan', 'a/b', '..', 'a?b', 'a#b', '-ab', 'a--b', '//evil.com', 7, null, undefined]) {
    assert.equal(movedLink(moved(username), here), null, String(username));
  }
  assert.equal(movedLink(new ApiError(404, 'USERNAME_CHANGED', 'x'), here), null);
});

test('a name from before today’s rules, taken back by its owner, is one as well', () => {
  const old = `${'a'.repeat(50)}-1f2e`;
  assert.equal(movedLink(moved(old), { ...here, search: '', hash: '' }), `/r/${old}/my-cv`);
});

test('only the answer about a changed username moves, and never to where we are', () => {
  assert.equal(movedLink(moved('lan-nguyen', 404, 'NOT_FOUND'), here), null);
  assert.equal(movedLink(moved('lan-nguyen', 500), here), null);
  assert.equal(movedLink(new TypeError('Failed to fetch'), here), null);
  assert.equal(movedLink(moved('lan'), here), null);
  assert.equal(movedLink(moved('lan-nguyen'), { pathname: '/dashboard', search: '', hash: '' }), null);
});

function storage() {
  const entries = new Map<string, string>();
  return {
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => void entries.set(key, value),
    removeItem: (key: string) => void entries.delete(key),
  };
}

test('an address reached by moving does not move again, also after a full page load', () => {
  const kept = storage();
  const first = createMoveMemory(() => kept);
  assert.equal(first.hasArrivedAt('/r/a/cv'), false);
  assert.equal(first.remember('/r/b/cv'), true);
  // The next page load.
  const second = createMoveMemory(() => kept);
  assert.equal(second.hasArrivedAt('/r/b/cv'), true);
  assert.equal(second.hasArrivedAt('/r/a/cv'), false);
});

test('a later visit may move again once the address has answered', () => {
  const kept = storage();
  const memory = createMoveMemory(() => kept);
  memory.remember('/r/b/cv');
  memory.settle('/r/b/cv');
  assert.equal(memory.hasArrivedAt('/r/b/cv'), false);
});

test('without storage the page remembers for itself and says it did not keep it', () => {
  const memory = createMoveMemory(() => {
    throw new Error('SecurityError');
  });
  assert.equal(memory.remember('/r/b/cv'), false);
  assert.equal(memory.hasArrivedAt('/r/b/cv'), true);
  memory.settle('/r/b/cv');
  assert.equal(memory.hasArrivedAt('/r/b/cv'), false);
});
