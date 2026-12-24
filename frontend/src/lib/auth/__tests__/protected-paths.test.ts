import assert from 'node:assert/strict';
import test from 'node:test';
import { isProtectedPath } from '../protected-paths.ts';

test('isProtectedPath: settings need a session, the AI Agents page does not', () => {
  assert.equal(isProtectedPath('/settings'), true);
  assert.equal(isProtectedPath('/settings/other'), true);
  assert.equal(isProtectedPath('/account'), true);
  assert.equal(isProtectedPath('/settings/integrations'), false);
  assert.equal(isProtectedPath('/settings/integrations/'), false);
  assert.equal(isProtectedPath('/settings/integrations-admin'), true);
  assert.equal(isProtectedPath('/dashboard'), false);
});
