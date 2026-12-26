import assert from 'node:assert/strict';
import test from 'node:test';

import { mailHref, profileHref, shownAddress, telHref, webHref } from '../link-targets.ts';

test('a web address becomes a link, with or without https://', () => {
  assert.equal(webHref('https://github.com/an/kho'), 'https://github.com/an/kho');
  assert.equal(webHref(' github.com/an '), 'https://github.com/an');
  assert.equal(webHref('http://an.example.com:8080/x?y=1#z'), 'http://an.example.com:8080/x?y=1#z');
});

test('nothing else does', () => {
  for (const text of [undefined, null, '', '  ', 'On request', 'an@example.com', 'javascript:alert(1)', 'data:text/html,x', 'file:///etc/x', 'ftp://a.example.com', 'https://', 'https://google.com@evil.example.com', 'localhost', '3.5']) {
    assert.equal(webHref(text), undefined, String(text));
  }
});

test('an e-mail address and a phone number', () => {
  assert.equal(mailHref('an.le@example.com'), 'mailto:an.le@example.com');
  assert.equal(mailHref('an.le at example.com'), undefined);
  assert.equal(mailHref('a@example.com?bcc=b@example.com'), undefined);
  assert.equal(telHref('+84 819 530 009'), 'tel:+84819530009');
  assert.equal(telHref('(090) 123-4567'), 'tel:0901234567');
  assert.equal(telHref('+44 (0)20 7946 0000'), 'tel:+442079460000');
  assert.equal(telHref('0901 234 567 / 0902 345 678'), undefined);
  assert.equal(telHref('123'), undefined);
  assert.equal(telHref('0901-234-567'), 'tel:0901234567');
  // An extension, or a second number.
  for (const text of ['(028) 3812 3456 - 101', '555-1234 - 555-5678', '(028) 3812 3456 (101)']) assert.equal(telHref(text), undefined, text);
});

test('a profile goes to its address, or to the usual one of its name', () => {
  assert.equal(profileHref({ network: 'LinkedIn', username: 'an', url: 'linkedin.com/in/an-le' }), 'https://linkedin.com/in/an-le');
  assert.equal(profileHref({ network: 'LinkedIn', username: '@an', url: '' }), 'https://www.linkedin.com/in/an');
  assert.equal(profileHref({ network: 'github', username: 'an' }), 'https://github.com/an');
  assert.equal(profileHref({ network: 'GitHub', username: 'github.com/an' }), 'https://github.com/an');
  assert.equal(profileHref({ network: 'Zalo', username: 'an' }), undefined);
  // A name with a dot is a name.
  assert.equal(profileHref({ network: 'LinkedIn', username: 'an.nguyen' }), 'https://www.linkedin.com/in/an.nguyen');
  assert.equal(profileHref({ network: 'Facebook', username: 'nguyen.vana' }), undefined);
  assert.equal(profileHref({ network: 'Facebook', username: 'https://facebook.com/nguyen.vana' }), 'https://facebook.com/nguyen.vana');
  assert.equal(profileHref({ network: 'GitHub', username: 'An Le' }), undefined);
});

test('an address is shown without https:// and the last slash, other text as it is', () => {
  assert.equal(shownAddress('https://an.example.com/'), 'an.example.com');
  assert.equal(shownAddress('http://www.an.example.com/a/b/'), 'www.an.example.com/a/b');
  assert.equal(shownAddress('LinkedIn: @an'), 'LinkedIn: @an');
});
