import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadSampleAvatar } from '../load-sample-avatar.ts';

const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]);

test('loads the role portrait as a PNG data URI', async () => {
  let requested = '';
  const fakeFetch = (async (url: string) => {
    requested = url;
    return new Response(pngBytes, { status: 200, headers: { 'content-type': 'image/png' } });
  }) as unknown as typeof fetch;
  const uri = await loadSampleAvatar('accounting', fakeFetch);
  assert.equal(requested, '/samples/avatars/accounting.png');
  assert.equal(uri, `data:image/png;base64,${Buffer.from(pngBytes).toString('base64')}`);
});

test('returns an empty string when the portrait cannot be loaded', async () => {
  const notFound = (async () => new Response('missing', { status: 404 })) as unknown as typeof fetch;
  const offline = (async () => {
    throw new TypeError('network down');
  }) as unknown as typeof fetch;
  assert.equal(await loadSampleAvatar('hr', notFound), '');
  assert.equal(await loadSampleAvatar('hr', offline), '');
});

test('a role draft carries the role template and the loaded portrait', async () => {
  const { createRoleDraft } = await import('../load-sample-avatar.ts');
  const fakeFetch = (async () => new Response(pngBytes, { status: 200 })) as unknown as typeof fetch;
  const draft = await createRoleDraft('accounting', fakeFetch);
  assert.equal(draft.templateId, 'photo-single');
  assert.equal(draft.designConfig.documentLanguage, 'vi');
  assert.match(draft.content.personalInfo.avatar ?? '', /^data:image\/png;base64,/);
});
