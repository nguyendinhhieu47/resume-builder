import assert from 'node:assert/strict';
import test from 'node:test';
import { isProtectedPath } from '../protected-paths.ts';

test('isProtectedPath: settings need a session, the pages that check it themselves do not', () => {
  assert.equal(isProtectedPath('/settings'), true);
  assert.equal(isProtectedPath('/settings/other'), true);
  assert.equal(isProtectedPath('/account'), true);
  assert.equal(isProtectedPath('/settings/integrations'), false);
  assert.equal(isProtectedPath('/settings/integrations/'), false);
  assert.equal(isProtectedPath('/settings/integrations-admin'), true);
  // The page itself turns away who is not signed in; an expired access token is no reason to.
  assert.equal(isProtectedPath('/settings/account'), false);
  assert.equal(isProtectedPath('/dashboard'), false);
});
