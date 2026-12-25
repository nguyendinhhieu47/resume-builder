import assert from 'node:assert/strict';
import test from 'node:test';

import { contrastRatio, ensureContrast } from '../template-colors.ts';
import { readableSidebarInk, resolvePdfPalette } from '../pdf-theme.ts';

test('contrastRatio follows WCAG (black on white is 21:1)', () => {
  assert.equal(Math.round(contrastRatio('#000000', '#ffffff')), 21);
  assert.equal(contrastRatio('#777777', '#777777'), 1);
});

test('ensureContrast keeps readable colours and fixes unreadable ones', () => {
  assert.equal(ensureContrast('#163a4a', '#ffffff'), '#163a4a');
  const onDark = ensureContrast('#1e2f45', '#2d3540');
  assert.ok(contrastRatio(onDark, '#2d3540') >= 3, onDark);
  const onPale = ensureContrast('#f6dfe4', '#fefcfc');
  assert.ok(contrastRatio(onPale, '#fefcfc') >= 3, onPale);
});

test('photo-template sidebars keep sub-ink readable for very dark and very light picks', () => {
  for (const [tpl, pick] of [['photo-band', '#1e2f45'], ['photo-blush', '#f6dfe4'], ['photo-lavender', '#f6dfe4'], ['photo-twotone', '#f6dfe4']]) {
    const p = resolvePdfPalette(tpl, pick);
    assert.ok(contrastRatio(p.sidebarSubInk!, p.sidebarBg!) >= 3, `${tpl} ${p.sidebarSubInk} on ${p.sidebarBg}`);
  }
});

test('existing templates keep their palette untouched', () => {
  assert.equal(resolvePdfPalette('gengar', '#f6dfe4').sidebarSubInk, '#f6dfe4');
});

test('sidebar section inks are guarded on photo templates only', () => {
  const darkBg = '#2d3540';
  const fixed = readableSidebarInk('photo-band', '#1e2f45', darkBg);
  assert.ok(contrastRatio(fixed, darkBg) >= 3, `${fixed} on ${darkBg}`);
  assert.equal(readableSidebarInk('gengar', '#1e2f45', darkBg), '#1e2f45');
});

test('a very light or very dark pick keeps the name and section titles readable on every template', async () => {
  const { TEMPLATE_SPECS } = await import('../template-specs.ts');
  for (const id of Object.keys(TEMPLATE_SPECS)) {
    for (const pick of ['#f6dfe4', '#fefcfc', '#0b0b0f']) {
      const p = resolvePdfPalette(id, pick);
      const nameBg = p.headerBg || p.pageBg;
      assert.ok(contrastRatio(p.nameInk, nameBg) >= 3, `${id} ${pick}: name ${p.nameInk} on ${nameBg}`);
      assert.ok(contrastRatio(p.secTitleInk, p.pageBg) >= 3, `${id} ${pick}: titles ${p.secTitleInk} on ${p.pageBg}`);
    }
  }
});

test('readable picks and the default palette are left exactly as chosen', () => {
  assert.equal(resolvePdfPalette('harvard-ats-clean', '#163a4a').secTitleInk, '#163a4a');
  assert.equal(resolvePdfPalette('harvard-ats-clean', '#163a4a').nameInk, '#163a4a');
  const plain = resolvePdfPalette('harvard-ats-clean');
  assert.equal(plain.secTitleInk, resolvePdfPalette('harvard-ats-clean', undefined).secTitleInk);
});

test('an own accent colour gets the ink that contrasts more on every colour band', async () => {
  const { resolvePhotoInks } = await import('../photo-shapes.ts');
  for (const pick of ['#d97706', '#e07a2f', '#ef4444', '#10b981', '#3b82f6', '#7f9a7e', '#1e2f45', '#f6dfe4', '#facc15', '#777777']) {
    for (const tpl of ['pikachu', 'ditto', 'gengar', 'ribbon-creative']) {
      const { headerInk, headerBg } = resolvePdfPalette(tpl, pick);
      const other = headerInk === '#ffffff' ? '#09090b' : '#ffffff';
      assert.ok(contrastRatio(headerInk!, headerBg!) >= contrastRatio(other, headerBg!), `${tpl} ${headerInk} on ${headerBg}`);
    }
    for (const tpl of ['photo-sunrise', 'photo-band', 'photo-twotone']) {
      const { hdrRule, headerInk } = resolvePdfPalette(tpl, pick);
      const { ink, subInk } = resolvePhotoInks(hdrRule, headerInk);
      // On a middle grey neither white nor near-black gets further than about 4.4.
      for (const drawn of [ink, subInk]) assert.ok(contrastRatio(drawn, hdrRule) >= 4.4, `${tpl} ${drawn} on ${hdrRule}`);
    }
  }
});
