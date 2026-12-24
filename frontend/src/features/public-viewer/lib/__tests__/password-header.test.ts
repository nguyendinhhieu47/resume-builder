import assert from 'node:assert/strict';
import test from 'node:test';

import { passwordHeader } from '../password-header.ts';

test('an ASCII password is sent byte for byte', () => {
  const ascii = 'Secret 123!~`"\\';
  assert.equal(passwordHeader(ascii), ascii);
});

test('other characters are sent as their UTF-8 bytes, which a header can hold', () => {
  for (const password of ['mật khẩu', 'é', '密码']) {
    const header = passwordHeader(password);
    assert.equal(Buffer.from(header, 'latin1').toString('utf8'), password);
    assert.equal(new Headers({ 'X-Share-Password': header }).get('X-Share-Password'), header);
  }
});
