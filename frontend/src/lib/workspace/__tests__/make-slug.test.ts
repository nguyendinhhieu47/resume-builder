import assert from 'node:assert/strict';
import test from 'node:test';

import { makeSlug } from '../types.ts';

test('makeSlug keeps Vietnamese words readable as ASCII', () => {
  assert.match(makeSlug('Thư xin việc Đà Nẵng'), /^thu-xin-viec-da-nang-[0-9a-f]{1,4}$/);
  assert.match(makeSlug('CV Lê Thị Hà'), /^cv-le-thi-ha-[0-9a-f]{1,4}$/);
  assert.match(makeSlug('履歴書'), /^document-[0-9a-f]{1,4}$/);
});
