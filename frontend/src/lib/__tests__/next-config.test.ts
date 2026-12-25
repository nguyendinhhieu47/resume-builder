import assert from 'node:assert/strict';
import test from 'node:test';

import nextConfig from '../../../next.config.ts';

test('the local proxy waits longer than any request the page makes', () => {
  // The draft of a letter, and the backend's own limit for an answer of the AI.
  const longest = 90_000;
  assert.ok((nextConfig.experimental?.proxyTimeout ?? 30_000) > longest);
});
