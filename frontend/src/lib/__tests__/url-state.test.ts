import assert from 'node:assert/strict';
import test from 'node:test';

import { parseAllowedQueryParam, serverSearchSnapshot } from '../url-state.ts';

const allowed = ['all', 'photo', 'modern'] as const;

test('the server render sees the query value the page was opened with', () => {
  const search = serverSearchSnapshot('category', 'photo');
  assert.equal(parseAllowedQueryParam(search, 'category', 'all', allowed), 'photo');
});

test('no or unknown initial value falls back to the default', () => {
  assert.equal(serverSearchSnapshot('category', undefined), '');
  assert.equal(parseAllowedQueryParam(serverSearchSnapshot('category', 'nope&x=1'), 'category', 'all', allowed), 'all');
  assert.equal(parseAllowedQueryParam(serverSearchSnapshot('category', ['modern', 'photo']), 'category', 'all', allowed), 'modern');
});
