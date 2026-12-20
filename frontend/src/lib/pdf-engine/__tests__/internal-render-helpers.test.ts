import assert from 'node:assert/strict';
import test from 'node:test';

import {
  buildSafePdfFilename,
  deriveInternalRenderToken,
  sanitizeServerAvatarDataUri,
  verifyInternalRenderToken,
} from '../internal-render-helpers.ts';

test('deriveInternalRenderToken uses explicit secret or deterministic HMAC of JWT secret', () => {
  assert.equal(deriveInternalRenderToken('  my-explicit-secret  ', 'jwt-key'), 'my-explicit-secret');

  const derived = deriveInternalRenderToken('', 'test-jwt-secret-32-chars-minimum-01');
  assert.equal(derived.length, 64);
  assert.match(derived, /^[0-9a-f]{64}$/);
  assert.equal(
    derived,
    deriveInternalRenderToken('', 'test-jwt-secret-32-chars-minimum-01')
  );
  assert.equal(deriveInternalRenderToken('', ''), '');
});

test('verifyInternalRenderToken performs constant-time equality check', () => {
  const expected = deriveInternalRenderToken('', 'secret-key');
  assert.equal(verifyInternalRenderToken(expected, expected), true);
  assert.equal(verifyInternalRenderToken(expected.slice(0, -1) + '0', expected), false);
  assert.equal(verifyInternalRenderToken('short', expected), false);
  assert.equal(verifyInternalRenderToken(null, expected), false);
  assert.equal(verifyInternalRenderToken('', ''), false);
});

test('sanitizeServerAvatarDataUri blocks external URLs and SVG while allowing safe raster data URIs', () => {
  assert.equal(sanitizeServerAvatarDataUri('http://169.254.169.254/latest/meta-data/'), undefined);
  assert.equal(sanitizeServerAvatarDataUri('https://attacker.example/avatar.png'), undefined);
  assert.equal(sanitizeServerAvatarDataUri('file:///etc/passwd'), undefined);
  assert.equal(
    sanitizeServerAvatarDataUri('data:image/svg+xml;base64,PHN2Zz48L3N2Zz4='),
    undefined
  );

  const validPng = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAC0lEQVR4nGNgAAIAAAUAAXpeqz8AAAAASUVORK5CYII=';
  assert.equal(sanitizeServerAvatarDataUri(validPng), validPng);
});

test('buildSafePdfFilename normalizes unicode, slashes, and falls back safely', () => {
  assert.equal(buildSafePdfFilename('Nguyễn Đình Hiếu CV', 'resume'), 'nguyen-dinh-hieu-cv.pdf');
  assert.equal(buildSafePdfFilename('../../etc/passwd', 'cover_letter'), 'etc-passwd.pdf');
  assert.equal(buildSafePdfFilename('---', 'cover_letter'), 'cover-letter.pdf');
  assert.equal(buildSafePdfFilename('', 'resume'), 'resume.pdf');
});
