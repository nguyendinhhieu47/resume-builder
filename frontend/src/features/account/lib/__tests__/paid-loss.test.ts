import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import type { CreditsOverview } from '../../../../contracts/billing.contract.ts';
import { paidLoss } from '../deletion.ts';

const overview = (over: Partial<CreditsOverview> = {}): CreditsOverview => ({
  configured: true,
  unlimited: false,
  available: true,
  reason: null,
  free: 3,
  paid: 0,
  next: 'free',
  trialExhausted: false,
  trialPending: false,
  trialUsedBefore: false,
  resumesAt: null,
  ...over,
});

const account = (over: Partial<CreditsOverview> = {}) => ({ isRegistered: true, overview: overview(over) });

describe('what deleting the account takes of the bought credits', () => {
  test('nothing when none are bought, free ones left or not', () => {
    assert.deepEqual(paidLoss(account({ paid: 0 })), { kind: 'none' });
  });

  test('their number when there are some, without the free ones', () => {
    assert.deepEqual(paidLoss(account({ paid: 42 })), { kind: 'count', count: 42 });
  });

  test('said without a number while the balance is not known', () => {
    assert.deepEqual(paidLoss({ isRegistered: true, overview: null }), { kind: 'unknown' });
  });

  test('a reading made without the account says nothing about its balance', () => {
    assert.deepEqual(paidLoss({ isRegistered: false, overview: null }), { kind: 'unknown' });
    assert.deepEqual(paidLoss({ isRegistered: false, overview: overview() }), { kind: 'unknown' });
  });

  test('unlimited or not offered here: nothing without bought credits', () => {
    assert.deepEqual(paidLoss(account({ unlimited: true, next: null })), { kind: 'none' });
    assert.deepEqual(paidLoss(account({ configured: false, available: false })), { kind: 'none' });
  });

  test('bought credits are named also where they are not used now', () => {
    assert.deepEqual(paidLoss(account({ unlimited: true, paid: 42 })), { kind: 'count', count: 42 });
    assert.deepEqual(paidLoss(account({ configured: false, paid: 42 })), { kind: 'count', count: 42 });
  });
});
