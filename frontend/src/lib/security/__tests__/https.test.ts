import assert from 'node:assert/strict';
import test from 'node:test';

import { isServedOverHttps } from '../https.ts';

test('COOKIE_SECURE decides, and production is https without it', () => {
  assert.equal(isServedOverHttps({ COOKIE_SECURE: 'false', NODE_ENV: 'production' }), false);
  assert.equal(isServedOverHttps({ COOKIE_SECURE: 'true', NODE_ENV: 'development' }), true);
  assert.equal(isServedOverHttps({ COOKIE_SECURE: '', NODE_ENV: 'production' }), true);
  assert.equal(isServedOverHttps({ NODE_ENV: 'development' }), false);
});
