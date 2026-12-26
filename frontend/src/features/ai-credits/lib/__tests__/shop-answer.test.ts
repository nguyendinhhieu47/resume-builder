import assert from 'node:assert/strict';
import test from 'node:test';

import { shop } from './samples-shop.ts';
import { ShopSchema } from '../../../../contracts/billing.contract.ts';

const donation = { bank: 'MBBank', account: '0123456789', holder: 'NGUYEN VAN A', qrUrl: 'https://vietqr.app/img?acc=1' };

test('a server that knows nothing of donations yet is understood', () => {
  const old: Record<string, unknown> = { ...shop() };
  delete old.donation;
  assert.equal(ShopSchema.parse(old).donation, null);
  assert.equal(ShopSchema.parse({ ...old, donation: null }).donation, null);
  assert.deepEqual(ShopSchema.parse({ ...old, donation }).donation, donation);
});
