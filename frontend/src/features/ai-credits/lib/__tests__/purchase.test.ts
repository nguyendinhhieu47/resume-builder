import assert from 'node:assert/strict';
import test from 'node:test';

import { createPurchase, purchaseProblem } from '../purchase.ts';

const answered = (status: number, code: string, meta: Record<string, unknown> = {}) =>
  Object.assign(new Error(code), { status, code, meta });

function setup({ isRegistered = true } = {}) {
  const orders: Array<{ pack: string; resolve: (order: { id: string }) => void; reject: (error: unknown) => void }> = [];
  const went: string[] = [];
  let reloads = 0;
  const purchase = createPurchase({
    isRegistered: () => isRegistered,
    openOrder: (pack) => new Promise((resolve, reject) => orders.push({ pack, resolve, reject })),
    go: (path) => went.push(path),
    onOutdated: () => void reloads++,
  });
  const place = { page: '/pricing' as const, from: '/cv-builder?id=7' };
  return { orders, went, purchase, place, reloads: () => reloads };
}

test('pressing twice makes one order and opens it once, with the way back', async () => {
  const { orders, went, purchase, place } = setup();
  const both = [purchase.buy('small', place), purchase.buy('small', place), purchase.buy('large', place)];
  assert.deepEqual(orders.map(({ pack }) => pack), ['small']);
  assert.equal(purchase.getSnapshot().pending, 'small');
  orders[0].resolve({ id: 'o-1' });
  await Promise.all(both);
  assert.deepEqual(went, ['/settings/credits/orders/o-1?from=%2Fcv-builder%3Fid%3D7']);
  assert.equal(purchase.getSnapshot().pending, null);
});

test('bought on the credits page, the way back is that page', async () => {
  const { orders, went, purchase } = setup();
  const buying = purchase.buy('small', { page: '/settings/credits', from: null });
  orders[0].resolve({ id: 'o-1' });
  await buying;
  assert.deepEqual(went, ['/settings/credits/orders/o-1?from=%2Fsettings%2Fcredits']);
});

test('a guest signs up first and comes back with the pack and the way back', async () => {
  const { orders, went, purchase, place } = setup({ isRegistered: false });
  await purchase.buy('medium', place);
  assert.equal(orders.length, 0);
  const url = new URL(went[0], 'http://a');
  assert.equal(url.pathname, '/register');
  assert.equal(url.searchParams.get('redirectTo'), '/pricing?pack=medium&from=%2Fcv-builder%3Fid%3D7');
});

test('an unconfirmed person confirms first and comes back the same way', async () => {
  const { orders, went, purchase, place } = setup();
  const buying = purchase.buy('medium', place);
  orders[0].reject(answered(403, 'EMAIL_NOT_VERIFIED'));
  await buying;
  const url = new URL(went[0], 'http://a');
  assert.equal(url.pathname, '/verify-email');
  assert.equal(url.searchParams.get('redirectTo'), '/pricing?pack=medium&from=%2Fcv-builder%3Fid%3D7');
  // Said as well: the next page can take a moment, or not open.
  assert.equal(purchase.getSnapshot().problem?.key, 'emailNotVerified');
});

test('a refusal is said at the pack, with what to do next', async () => {
  const time = '2026-12-25T17:00:00Z';
  const cases: Array<[unknown, string, string | null, string | null]> = [
    [answered(429, 'TOO_MANY_ORDERS', { resumesAt: time }), 'tooManyOrders', time, null],
    [answered(429, 'RATE_LIMITED'), 'tooFast', null, null],
    [answered(503, 'SALES_CLOSED', { resumesAt: time }), 'salesPaused', time, null],
    [answered(503, 'SALES_CLOSED'), 'salesClosed', null, null],
    [answered(422, 'PACK_UNKNOWN'), 'packUnknown', null, null],
    [answered(403, 'REGISTRATION_REQUIRED'), 'registrationRequired', null, '/register'],
    [answered(403, 'EMAIL_NOT_VERIFIED'), 'emailNotVerified', null, '/verify-email'],
    [answered(401, 'UNAUTHORIZED'), 'sessionEnded', null, '/login'],
    [answered(401, 'SESSION_CHANGED'), 'sessionEnded', null, '/login'],
    [answered(500, 'DB_CREATE_ORDER'), 'general', null, null],
    [new TypeError('Failed to fetch'), 'offline', null, null],
    [Object.assign(new Error('late'), { name: 'AbortError' }), 'general', null, null],
  ];
  for (const [error, key, at, leadsTo] of cases) {
    const { orders, purchase, place } = setup();
    const buying = purchase.buy('small', place);
    orders[0].reject(error);
    await buying;
    const { pending, problem } = purchase.getSnapshot();
    assert.equal(pending, null);
    assert.deepEqual([problem?.pack, problem?.key, problem?.time], ['small', key, at], key);
    assert.equal(problem?.path ? new URL(problem.path, 'http://a').pathname : null, leadsTo, key);
  }
});

test('a pause without its end does not promise one', () => {
  assert.equal(purchaseProblem(answered(429, 'TOO_MANY_ORDERS')).key, 'tooManyOrdersToday');
  assert.equal(purchaseProblem(answered(503, 'SALES_CLOSED', { resumesAt: 'soon' })).key, 'salesClosed');
});

test('what the page shows is read again when the server says that it is outdated', async () => {
  for (const [error, times] of [
    [answered(503, 'SALES_CLOSED'), 1],
    [answered(422, 'PACK_UNKNOWN'), 1],
    [answered(429, 'TOO_MANY_ORDERS'), 0],
  ] as const) {
    const { orders, purchase, place, reloads } = setup();
    const buying = purchase.buy('small', place);
    orders[0].reject(error);
    await buying;
    assert.equal(reloads(), times);
  }
});

test('a new press takes the old refusal away', async () => {
  const { orders, purchase, place } = setup();
  const first = purchase.buy('small', place);
  orders[0].reject(answered(500, 'X'));
  await first;
  void purchase.buy('large', place);
  assert.deepEqual(purchase.getSnapshot(), { pending: 'large', problem: null });
});
