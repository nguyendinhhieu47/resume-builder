import assert from 'node:assert/strict';
import test from 'node:test';
import { KEEPALIVE_BODY_LIMIT, buildUnloadPatch } from '../unload-patch.ts';

const bytes = (v: unknown) => new TextEncoder().encode(JSON.stringify(v)).length;

test('small patch passes through unchanged', () => {
  const patch = { title: 'CV', content: { personalInfo: { fullName: 'A' } } };
  assert.deepEqual(buildUnloadPatch(patch), patch);
});

test('700 KB avatar data URI is stripped and result fits the limit', () => {
  const avatar = 'data:image/png;base64,' + 'A'.repeat(700 * 1024);
  const patch = { title: 'CV', content: { personalInfo: { fullName: 'A', avatar }, summary: 'hi' } };
  const out = buildUnloadPatch(patch) as { content: { personalInfo: Record<string, unknown> } };
  assert.ok(out);
  assert.equal(out.content.personalInfo.avatar, undefined);
  assert.equal(out.content.personalInfo.fullName, 'A');
  assert.ok(bytes(out) <= KEEPALIVE_BODY_LIMIT);
  assert.ok(!JSON.stringify(out).includes('data:image'));
});

test('oversize text-only patch returns null', () => {
  const patch = { content: { summary: 'x'.repeat(KEEPALIVE_BODY_LIMIT + 10) } };
  assert.equal(buildUnloadPatch(patch), null);
});

test('oversize even after stripping returns null', () => {
  const avatar = 'data:image/png;base64,' + 'A'.repeat(1000);
  const patch = { content: { personalInfo: { avatar }, summary: 'x'.repeat(KEEPALIVE_BODY_LIMIT) } };
  assert.equal(buildUnloadPatch(patch), null);
});

test('does not mutate the input patch', () => {
  const avatar = 'data:image/png;base64,' + 'A'.repeat(700 * 1024);
  const patch = { content: { personalInfo: { avatar } } };
  buildUnloadPatch(patch);
  assert.equal(patch.content.personalInfo.avatar, avatar);
});
