import assert from 'node:assert/strict';
import test from 'node:test';

import { bestInk, contrastRatio, ensureContrast, readableShade } from '../template-colors.ts';
import { readableSidebarInk, resolvePdfPalette, skillFill, visibleFill } from '../pdf-theme.ts';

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

test('text in an own accent takes a readable shade, lines and dots keep the colour as picked', () => {
  const { sidebarSubInk, sidebarBg, sidebarRule, hdrRule, accentFill } = resolvePdfPalette('gengar', '#f6dfe4');
  assert.ok(contrastRatio(sidebarSubInk!, sidebarBg!) >= 4.5, `${sidebarSubInk} on ${sidebarBg}`);
  assert.deepEqual([sidebarRule, hdrRule, accentFill], ['#f6dfe4', '#f6dfe4', '#f6dfe4']);
});

test('readableShade keeps a readable colour, and otherwise stops at the first shade that is', () => {
  assert.equal(readableShade('#163a4a', '#ffffff', 4.5), '#163a4a');
  const green = readableShade('#10b981', '#ffffff', 4.5);
  assert.ok(contrastRatio(green, '#ffffff') >= 4.5 && contrastRatio(green, '#ffffff') < 4.7, green);
  // The same hue: red, green and blue keep their proportions on the way to black.
  const [r, g, b] = [1, 3, 5].map((at) => parseInt(green.slice(at, at + 2), 16) / parseInt('#10b981'.slice(at, at + 2), 16));
  assert.ok(Math.abs(g - b) < 0.02 && Math.abs(r - g) < 0.05, green);
  assert.ok(contrastRatio(readableShade('#1e293b', '#0a0f18', 4.5), '#0a0f18') >= 4.5);
});

test('bestInk reaches 4.5:1 on every grey', () => {
  for (let level = 0; level <= 255; level++) {
    const grey = `#${level.toString(16).padStart(2, '0').repeat(3)}`;
    assert.ok(contrastRatio(bestInk(grey), grey) >= 4.5, grey);
  }
});

test('the filled part of a skill level is the accent only where it is clear of the empty part', () => {
  // Light paper with a grey track, then the side column of monolith-dark.
  assert.equal(skillFill('#10b981', '#10b981', '#ffffff', '#e6e6e7'), '#10b981');
  assert.equal(skillFill('#fef08a', '#a49b59', '#ffffff', '#e6e6e7'), '#a49b59');
  assert.equal(skillFill('#d4af37', '#d4af37', '#18181b', '#424244'), '#d4af37');
  for (const [accent, ink] of [['#4c1d95', '#7753ae'], ['#000000', '#666666']]) {
    const fill = skillFill(accent, ink, '#18181b', '#424244');
    assert.ok(contrastRatio(fill, '#424244') >= 2 && contrastRatio(fill, '#18181b') > contrastRatio('#424244', '#18181b'), fill);
  }
});

test('a fill that cannot be told from the paper gives way to the readable ink', () => {
  assert.equal(visibleFill('#fefcfc', '#959494', '#ffffff'), '#959494');
  assert.equal(visibleFill('#fef08a', '#a49b59', '#ffffff'), '#fef08a');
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
      const { headerStyle } = TEMPLATE_SPECS[id];
      const nameBg = headerStyle.endsWith('-band') ? p.headerBg! : p.pageBg;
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
      for (const drawn of [ink, subInk]) assert.ok(contrastRatio(drawn, hdrRule) >= 4.5, `${tpl} ${drawn} on ${hdrRule}`);
    }
  }
});
