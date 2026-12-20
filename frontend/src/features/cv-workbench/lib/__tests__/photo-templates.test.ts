import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';

import { TEMPLATE_SPECS } from '../../../../lib/pdf-engine/template-specs.ts';
import { PHOTO_TEMPLATE_IDS } from '../../../../lib/pdf-engine/template-specs-photo.ts';
import { RESUME_TEMPLATES } from '../templates.ts';
import { PHOTO_FEATURE_KEYS } from '../templates-photo.ts';

const LOCALES = ['vi', 'en', 'ja', 'ko', 'zh-CN', 'zh-TW'];
const messagesDir = resolve(import.meta.dirname, '../../../../i18n/messages');

function common(locale: string): Record<string, unknown> {
  return JSON.parse(readFileSync(resolve(messagesDir, locale, 'common.json'), 'utf8'));
}

test('the 14 photo templates are listed in spec order', () => {
  assert.deepEqual(
    [...PHOTO_TEMPLATE_IDS],
    [
      'photo-sage', 'photo-navy', 'photo-teal', 'photo-elegant', 'photo-band', 'photo-single', 'photo-blush',
      'photo-sunrise', 'photo-burgundy', 'photo-timeline', 'photo-graduate', 'photo-lavender', 'photo-minimal', 'photo-twotone',
    ]
  );
});

test('every photo template has a spec and a catalog entry in the photo category', () => {
  for (const id of PHOTO_TEMPLATE_IDS) {
    const spec = TEMPLATE_SPECS[id];
    const tpl = RESUME_TEMPLATES.find((t) => t.id === id);
    assert.ok(spec, `missing spec ${id}`);
    assert.ok(tpl, `missing catalog entry ${id}`);
    assert.equal(tpl.category, 'photo');
    assert.equal(tpl.columns, spec.columns);
    assert.equal(tpl.imageUrl, `/templates/previews/${id}.webp`);
    assert.ok(tpl.featureKeys && tpl.featureKeys.length > 0);
    for (const k of tpl.featureKeys) assert.ok((PHOTO_FEATURE_KEYS as readonly string[]).includes(k), `${id}: unknown feature ${k}`);
  }
  assert.equal(RESUME_TEMPLATES.length, 46);
});

test('ATS-friendly label only on photo-elegant, photo-single, photo-timeline, photo-minimal', () => {
  const safe = RESUME_TEMPLATES.filter((t) => t.category === 'photo' && t.atsSafe).map((t) => t.id).sort();
  assert.deepEqual(safe, ['photo-elegant', 'photo-minimal', 'photo-single', 'photo-timeline']);
});

test('every locale names and describes every photo template', () => {
  for (const locale of LOCALES) {
    const photo = common(locale).photoTemplates as Record<string, Record<string, string>>;
    assert.ok(photo, `${locale}: missing photoTemplates`);
    for (const id of PHOTO_TEMPLATE_IDS) {
      for (const field of ['name', 'subtitle', 'description', 'bestFor']) {
        const value = photo[id]?.[field];
        assert.ok(typeof value === 'string' && value.trim().length > 0, `${locale}: ${id}.${field}`);
      }
    }
    for (const k of PHOTO_FEATURE_KEYS) {
      assert.ok(typeof photo.features?.[k] === 'string' && photo.features[k].trim(), `${locale}: features.${k}`);
    }
  }
});

test('no photo template borrows a competitor name', () => {
  for (const locale of LOCALES) {
    const text = JSON.stringify(common(locale).photoTemplates);
    assert.doesNotMatch(text, /topcv/i);
  }
  for (const tpl of RESUME_TEMPLATES) assert.doesNotMatch(JSON.stringify(tpl), /topcv/i);
});

/** Width and height of a WebP file (lossy VP8, lossless VP8L or extended VP8X). */
function webpSize(buf: Buffer): { width: number; height: number } {
  assert.equal(buf.toString('ascii', 0, 4), 'RIFF');
  assert.equal(buf.toString('ascii', 8, 12), 'WEBP');
  const chunk = buf.toString('ascii', 12, 16);
  if (chunk === 'VP8X') return { width: 1 + buf.readUIntLE(24, 3), height: 1 + buf.readUIntLE(27, 3) };
  if (chunk === 'VP8L') {
    const bits = buf.readUInt32LE(21);
    return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
  }
  return { width: buf.readUInt16LE(26) & 0x3fff, height: buf.readUInt16LE(28) & 0x3fff };
}

test('every photo template has a 640x906 preview image', () => {
  const publicDir = resolve(import.meta.dirname, '../../../../../public');
  for (const tpl of RESUME_TEMPLATES.filter((t) => t.category === 'photo')) {
    assert.equal(tpl.imageUrl, `/templates/previews/${tpl.id}.webp`);
    const size = webpSize(readFileSync(resolve(publicDir, `.${tpl.imageUrl}`)));
    assert.deepEqual(size, { width: 640, height: 906 }, tpl.id);
  }
});

test('the size reader agrees with an existing 640x906 preview', () => {
  const publicDir = resolve(import.meta.dirname, '../../../../../public');
  const size = webpSize(readFileSync(resolve(publicDir, 'templates/previews/harvard-ats-clean.webp')));
  assert.deepEqual(size, { width: 640, height: 906 });
});

test('graduateOrder promises the sample order, not an automatic reorder', () => {
  const feature = (locale: string) =>
    ((common(locale).photoTemplates as Record<string, Record<string, string>>).features).graduateOrder;
  assert.match(feature('en'), /sample/i);
  assert.match(feature('vi'), /CV mẫu/);
  const graduate = RESUME_TEMPLATES.find((t) => t.featureKeys?.includes('graduateOrder'));
  assert.equal(graduate?.id, 'photo-graduate');
});

test('catalog leads with ATS-friendly templates and keeps the photo group last', () => {
  assert.equal(RESUME_TEMPLATES[0].id, 'harvard-ats-clean');
  assert.ok(RESUME_TEMPLATES.slice(0, 5).every((t) => t.atsSafe && t.category !== 'photo'));
  const firstPhoto = RESUME_TEMPLATES.findIndex((t) => t.category === 'photo');
  assert.ok(RESUME_TEMPLATES.slice(firstPhoto).every((t) => t.category === 'photo'));
  assert.ok(RESUME_TEMPLATES.every((t) => !t.id.startsWith('vn-')), 'no Vietnam-branded ids');
});
