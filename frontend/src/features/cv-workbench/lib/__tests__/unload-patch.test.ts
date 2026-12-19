import assert from 'node:assert/strict';
import test from 'node:test';
import { KEEPALIVE_BODY_LIMIT, buildUnloadPatch } from '../unload-patch.ts';

test('small patch passes through unchanged', () => {
  const patch = { title: 'CV', content: { personalInfo: { fullName: 'A' } } };
  assert.equal(buildUnloadPatch(patch), patch);
});

test('700 KB avatar data URI is never stripped: patch is skipped', () => {
  const avatar = 'data:image/png;base64,' + 'A'.repeat(700 * 1024);
  const patch = { content: { personalInfo: { fullName: 'A', avatar } } };
  assert.equal(buildUnloadPatch(patch), null);
  assert.equal(patch.content.personalInfo.avatar, avatar);
});

test('oversize text-only patch returns null', () => {
  const patch = { content: { summary: 'x'.repeat(KEEPALIVE_BODY_LIMIT + 10) } };
  assert.equal(buildUnloadPatch(patch), null);
});

test('patch exactly at the limit is kept', () => {
  const overhead = JSON.stringify({ s: '' }).length;
  const patch = { s: 'x'.repeat(KEEPALIVE_BODY_LIMIT - overhead) };
  assert.equal(buildUnloadPatch(patch), patch);
});
