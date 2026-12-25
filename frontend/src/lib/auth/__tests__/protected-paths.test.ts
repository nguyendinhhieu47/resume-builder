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
  // An order waits half an hour, as long as an access token lives: a reload must find the way back.
  assert.equal(isProtectedPath('/settings/credits'), false);
  assert.equal(isProtectedPath('/settings/credits/orders/o-1'), false);
  assert.equal(isProtectedPath('/settings/credits-report'), true);
  assert.equal(isProtectedPath('/dashboard'), false);
});
