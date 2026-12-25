import assert from 'node:assert/strict';
import test from 'node:test';

import { SUPPORTED_LOCALES } from '../../../../i18n/locales.ts';
import { copyableAmount, formatVnd, withoutSpaces } from '../money.ts';

test('a price reads like a price in each language, always in đồng and without decimals', () => {
  assert.equal(formatVnd(25000, 'vi'), '25.000đ');
  assert.equal(formatVnd(1250000, 'vi'), '1.250.000đ');
  assert.equal(formatVnd(25000, 'en'), '₫25,000');
  for (const locale of SUPPORTED_LOCALES) {
    assert.match(formatVnd(833.33, locale), /^(₫\s?833|833đ|833\s?₫)$/, locale);
  }
});

test('what is copied goes into a banking app as it is', () => {
  assert.equal(copyableAmount(25000), '25000');
  assert.equal(copyableAmount(1250000), '1250000');
  assert.equal(withoutSpaces('0123 456 789'), '0123456789');
  assert.equal(withoutSpaces(' EZCV 7K2M\u00a09PQR\n'), 'EZCV7K2M9PQR');
});
