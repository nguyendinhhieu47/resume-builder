import assert from 'node:assert/strict';
import test from 'node:test';

import { SUPPORTED_LOCALES } from '../../../i18n/locales.ts';
import { addressForms, asksAddress } from '../address.ts';

test('only where the words for "you" differ is somebody asked', () => {
  assert.deepEqual(SUPPORTED_LOCALES.filter(asksAddress).sort(), ['vi', 'zh-CN', 'zh-TW']);
});

test('the word at the beginning of a sentence', () => {
  assert.deepEqual(addressForms('đại ca'), { you: 'đại ca', You: 'Đại ca' });
  assert.deepEqual(addressForms('親分'), { you: '親分', You: '親分' });
});
