import assert from 'node:assert/strict';
import test from 'node:test';

import { clock, orderView, secondsLeft } from '../order-view.ts';
import { order } from './samples-shop.ts';

const EXPIRES_AT = '2026-12-25T03:30:00Z';
const EXPIRY = Date.parse(EXPIRES_AT);

test('waiting and just expired orders can be paid; the money counts for both', () => {
  assert.deepEqual(orderView(order(), EXPIRY - 1), { kind: 'waiting', canPay: true, credits: 0, excessVnd: 0 });
  assert.deepEqual(orderView(order({ state: 'expired' }), EXPIRY + 1000), { kind: 'expired', canPay: true, credits: 0, excessVnd: 0 });
});

test('an old order is not offered for payment any more: its price may have changed', () => {
  const view = orderView(order({ state: 'expired' }), EXPIRY + 25 * 3_600_000);
  assert.deepEqual([view.kind, view.canPay], ['old', false]);
  // The last answer, from before the tab was left, still says "waiting".
  const left = orderView(order(), EXPIRY + 25 * 3_600_000);
  assert.deepEqual([left.kind, left.canPay], ['old', false]);
});

test('without the account there is nothing to pay to', () => {
  assert.equal(orderView(order({ bank: null }), EXPIRY - 1).canPay, false);
});

test('too little money: how much is missing, or, when the sum would do, another reason', () => {
  const short = orderView(order({ state: 'short', receivedVnd: 10000, missingVnd: 15000 }), EXPIRY);
  assert.deepEqual([short.kind, short.canPay], ['short', false]);
  const unclear = orderView(order({ state: 'short', receivedVnd: 25000, missingVnd: 0 }), EXPIRY);
  assert.deepEqual([unclear.kind, unclear.canPay], ['shortUnclear', false]);
});

test('a paid order never invites to pay again', () => {
  const paid = order({ state: 'paid', receivedVnd: 25000, missingVnd: 0, creditsGranted: 30 });
  assert.deepEqual(orderView(paid, EXPIRY - 1), { kind: 'paid', canPay: false, credits: 30, excessVnd: 0 });
});

test('paid twice is no excess, paid too much is', () => {
  const paid = { state: 'paid', missingVnd: 0 } as const;
  assert.equal(orderView(order({ ...paid, receivedVnd: 50000, creditsGranted: 60 }), EXPIRY).excessVnd, 0);
  assert.equal(orderView(order({ ...paid, receivedVnd: 30000, creditsGranted: 30 }), EXPIRY).excessVnd, 5000);
  assert.equal(orderView(order({ ...paid, receivedVnd: 55000, creditsGranted: 60 }), EXPIRY).excessVnd, 5000);
  // Given by hand for a part of the price.
  assert.equal(orderView(order({ ...paid, receivedVnd: 10000, creditsGranted: 10 }), EXPIRY).excessVnd, 0);
});

test('paid, but this account got nothing: no number is claimed', () => {
  const view = orderView(order({ state: 'paid', receivedVnd: 25000, missingVnd: 0, creditsGranted: 0 }), EXPIRY);
  assert.deepEqual([view.kind, view.excessVnd], ['paidElsewhere', 0]);
});

test('money paid back is neither received nor asked for again', () => {
  const back = { state: 'paid', missingVnd: 0, receivedVnd: 0, creditsGranted: 30, refundedVnd: 25000, creditsRefunded: 30 } as const;
  assert.deepEqual(orderView(order(back), EXPIRY), { kind: 'refunded', canPay: false, credits: 0, excessVnd: 0 });
  // All of it had gone to another account.
  assert.equal(orderView(order({ ...back, creditsGranted: 0, creditsRefunded: 0 }), EXPIRY).kind, 'refunded');
  // Too little had come and was sent back: the server waits again, but nobody should pay again unasked.
  for (const state of ['waiting', 'expired'] as const) {
    const view = orderView(order({ state, refundedVnd: 10000 }), EXPIRY - 1);
    assert.deepEqual([view.kind, view.canPay], ['refunded', false]);
  }
});

test('of an order paid twice, what was not paid back stays', () => {
  const twice = { state: 'paid', missingVnd: 0, receivedVnd: 25000, creditsGranted: 60, refundedVnd: 25000, creditsRefunded: 30 } as const;
  assert.deepEqual(orderView(order(twice), EXPIRY), { kind: 'paid', canPay: false, credits: 30, excessVnd: 0 });
  // What is left bought nothing for this account.
  const left = orderView(order({ ...twice, receivedVnd: 10000, creditsGranted: 30 }), EXPIRY);
  assert.deepEqual([left.kind, left.credits, left.excessVnd], ['shortUnclear', 0, 0]);
});

test('the countdown stops at zero', () => {
  assert.equal(secondsLeft(EXPIRES_AT, EXPIRY - 29 * 60_000 - 12_000), 29 * 60 + 12);
  assert.equal(secondsLeft(EXPIRES_AT, EXPIRY - 1), 1);
  assert.equal(secondsLeft(EXPIRES_AT, EXPIRY + 5000), 0);
  // The server's clock is known to a second only: a new order must not show 30:01.
  assert.equal(secondsLeft(EXPIRES_AT, EXPIRY - 30 * 60_000 - 900), 30 * 60);
  assert.deepEqual([1752, 65, 9, 0].map(clock), ['29:12', '1:05', '0:09', '0:00']);
});
