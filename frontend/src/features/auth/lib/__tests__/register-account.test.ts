import assert from 'node:assert/strict';
import test from 'node:test';

import { registerAccount, type AuthRequest } from '../register-account.ts';

const input = { name: 'An', email: 'an@b.co', password: '12345678', locale: 'vi' };

function setUp(results: boolean[]) {
  const sent: AuthRequest[] = [];
  const answer = ({ path }: AuthRequest) =>
    path === '/auth/register' ? { session: sent.length, verificationSent: false } : { session: sent.length };
  const call = async (request: AuthRequest) => {
    sent.push(request);
    return results.shift() ? { ok: true as const, data: answer(request) } : { ok: false as const, error: 'Email already registered' };
  };
  return { sent, call };
}

test('kept, or nothing to ask about: the guest becomes the account', async () => {
  const { sent, call } = setUp([true]);
  assert.deepEqual(await registerAccount(call, input, { isGuestDropped: false }), {
    ok: true,
    data: { session: 1, verificationSent: false },
  });
  assert.deepEqual(sent, [{ path: '/auth/register', payload: input, asGuest: true }]);
});

test('not kept: a new account without the guest, who is then deleted', async () => {
  const { sent, call } = setUp([true, true]);
  assert.deepEqual(await registerAccount(call, input, { isGuestDropped: true }), {
    ok: true,
    // The new session, and what only the sign-up knew.
    data: { session: 2, verificationSent: false },
  });
  assert.deepEqual(sent, [
    { path: '/auth/register', payload: input, asGuest: false },
    { path: '/auth/login', payload: { email: input.email, password: input.password, mergeGuest: false }, asGuest: true },
  ]);
});

test('the account counts even when the guest could not be deleted; a refusal deletes nobody', async () => {
  assert.deepEqual(await registerAccount(setUp([true, false]).call, input, { isGuestDropped: true }), {
    ok: true,
    data: { session: 1, verificationSent: false },
  });
  const refused = setUp([false]);
  assert.equal((await registerAccount(refused.call, input, { isGuestDropped: true })).ok, false);
  assert.equal(refused.sent.length, 1);
});
