import assert from 'node:assert/strict';
import test from 'node:test';

import type { ResumeSectionOrderKey } from '@/contracts/cv.contract';
import { getTemplateSpec } from '../template-specs.ts';
import { resolveAvatarShape, resolveSidebarKeys, resolveTwoColGapPt } from '../photo-layout.ts';

const fallback = new Set<ResumeSectionOrderKey>(['skills', 'languages']);

test('resolveSidebarKeys uses the template list when it has one', () => {
  const spec = { ...getTemplateSpec('chikorita'), sidebarSectionKeys: ['education', 'skills'] as ResumeSectionOrderKey[] };
  assert.deepEqual([...resolveSidebarKeys(spec, fallback)].sort(), ['education', 'skills']);
});

test('resolveSidebarKeys falls back to the shared list', () => {
  assert.equal(resolveSidebarKeys(getTemplateSpec('chikorita'), fallback), fallback);
});

test('resolveAvatarShape: user choice, then template default, then circle', () => {
  const spec = { ...getTemplateSpec('chikorita'), defaultAvatarShape: 'rounded' as const };
  assert.equal(resolveAvatarShape(spec, { avatarShape: 'square' } as never), 'square');
  assert.equal(resolveAvatarShape(spec, undefined), 'rounded');
  assert.equal(resolveAvatarShape(getTemplateSpec('chikorita'), undefined), 'circle');
});

test('resolveTwoColGapPt widens the gap only for full-height sidebars', () => {
  assert.equal(resolveTwoColGapPt(getTemplateSpec('chikorita')), 14);
  assert.equal(resolveTwoColGapPt({ ...getTemplateSpec('chikorita'), sidebarBleed: true }), 28);
});

test('isPhotoHeaderStyle recognises only the photo- header styles', async () => {
  const { isPhotoHeaderStyle } = await import('../photo-layout.ts');
  assert.equal(isPhotoHeaderStyle('photo-split'), true);
  assert.equal(isPhotoHeaderStyle('solid-band'), false);
});

test('templateSidebarKeys follows each template (canvas move controls use it)', async () => {
  const { templateSidebarKeys } = await import('../photo-layout.ts');
  assert.equal(templateSidebarKeys(getTemplateSpec('photo-sage')).has('education'), true);
  assert.equal(templateSidebarKeys(getTemplateSpec('photo-sage')).has('certifications'), false);
  assert.deepEqual(
    [...templateSidebarKeys(getTemplateSpec('chikorita'))].sort(),
    ['awards', 'certifications', 'interests', 'languages', 'skills']
  );
});
