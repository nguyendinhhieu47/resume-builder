import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { argbFromHex, Hct } from '@material/material-color-utilities';

import { buildTokens, CONTRAST_PAIRS, renderCss } from '../../../scripts/design-tokens/palette.mjs';

const THEMES = ['light', 'dark'] as const;

function channels(hex: string): number[] {
  assert.match(hex, /^#[0-9a-f]{6}$/);
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
}

// WCAG 2.x relative luminance and contrast ratio, independent of the colour library.
function luminance(hex: string): number {
  const [r, g, b] = channels(hex).map((c) => {
    const s = c / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

test('generator is deterministic', () => {
  assert.equal(renderCss(buildTokens()), renderCss(buildTokens()));
});

test('committed file matches the generator', () => {
  const committed = readFileSync(new URL('../tokens.generated.css', import.meta.url), 'utf8');
  assert.equal(committed.replace(/\r\n/g, '\n'), renderCss(buildTokens()));
});

// The tone is set by contrast, so the channels move away from the seed; hue and vividness must not.
test("brand primary keeps the seed's indigo", () => {
  const seed = Hct.fromInt(argbFromHex('#3d5afe'));
  const primary = Hct.fromInt(argbFromHex(buildTokens().light['md-sys-color-primary']));
  assert.ok(Math.abs(primary.hue - seed.hue) <= 5, `hue ${primary.hue} vs ${seed.hue}`);
  assert.ok(primary.chroma >= seed.chroma * 0.85, `chroma ${primary.chroma} vs ${seed.chroma}`);
});

test('every on-colour role has a contrast pair', () => {
  const covered = new Set(CONTRAST_PAIRS.map((pair) => pair.fg));
  const uncovered = Object.keys(buildTokens().light)
    .map((key) => key.replace('md-sys-color-', ''))
    .filter((role) => /^(inverse-)?on-/.test(role) && !covered.has(role));
  assert.deepEqual(uncovered, []);
});

test('the required surface and accent pairs are listed', () => {
  const listed = new Set(CONTRAST_PAIRS.map(({ fg, bg, min }) => `${fg} on ${bg} at ${min}`));
  const surfaces = ['', '-container-lowest', '-container-low', '-container', '-container-high',
    '-container-highest'].map((suffix) => `surface${suffix}`);
  const accentSurfaces = surfaces.filter((name) => name !== 'surface-container-lowest');
  const statuses = ['success', 'warning', 'attention', 'progress', 'closed', 'info', 'letter',
    'neutral'];
  const accents = ['primary', 'error', ...statuses.map((name) => `status-${name}`)];
  const required = [
    ...['on-surface', 'on-surface-variant', 'on-surface-muted'].flatMap((fg) =>
      surfaces.map((bg) => `${fg} on ${bg} at 4.5`),
    ),
    ...accents.flatMap((fg) => accentSurfaces.map((bg) => `${fg} on ${bg} at 4.5`)),
    'outline on surface at 3',
  ];
  assert.deepEqual(required.filter((pair) => !listed.has(pair)), []);
});

test('every contrast pair passes AA in both themes', () => {
  const tokens = buildTokens();
  const failures: string[] = [];
  for (const theme of THEMES) {
    for (const { fg, bg, min } of CONTRAST_PAIRS) {
      const ratio = contrast(
        tokens[theme][`md-sys-color-${fg}`],
        tokens[theme][`md-sys-color-${bg}`],
      );
      if (ratio < min) failures.push(`${theme}: ${fg} on ${bg} is ${ratio.toFixed(2)} < ${min}`);
    }
  }
  assert.deepEqual(failures, []);
});

// Text on its own state layer: text and outlined buttons, danger menu items and invalid field labels
// draw the accent over a layer of itself, on surfaces up to surface-container-highest.
test('accent text passes AA while hovered, focused and pressed', () => {
  const css = readFileSync(new URL('../tokens.css', import.meta.url), 'utf8');
  const layers = ['hover', 'focus', 'pressed'].map((state) => {
    const percent = css.match(new RegExp(`--md-sys-state-${state}-opacity: (\\d+)%`))?.[1];
    assert.ok(percent, `--md-sys-state-${state}-opacity`);
    return { state, opacity: Number(percent) / 100 };
  });
  const cases = [
    ...['primary', 'error'].flatMap((fg) =>
      ['', '-container-low', '-container', '-container-high', '-container-highest'].map((suffix) => ({
        fg,
        bg: `surface${suffix}`,
      })),
    ),
    { fg: 'inverse-primary', bg: 'inverse-surface' },
  ];
  const tokens = buildTokens();
  const failures: string[] = [];
  for (const theme of THEMES) {
    for (const { fg, bg } of cases) {
      const text = tokens[theme][`md-sys-color-${fg}`];
      const surface = channels(tokens[theme][`md-sys-color-${bg}`]);
      for (const { state, opacity } of layers) {
        // color-mix(in srgb, surface, text opacity)
        const mixed = channels(text).map((c, i) => Math.round(c * opacity + surface[i] * (1 - opacity)));
        const ratio = contrast(text, `#${mixed.map((c) => c.toString(16).padStart(2, '0')).join('')}`);
        if (ratio < 4.5) failures.push(`${theme}: ${fg} ${state} on ${bg} is ${ratio.toFixed(2)}`);
      }
    }
  }
  assert.deepEqual(failures, []);
});

test('attention is told apart from warning and error', () => {
  const tokens = buildTokens();
  for (const theme of THEMES) {
    const attention = channels(tokens[theme]['md-sys-color-status-attention-container']);
    for (const other of ['status-warning-container', 'error-container']) {
      const rgb = channels(tokens[theme][`md-sys-color-${other}`]);
      const distance = Math.hypot(...attention.map((c, i) => c - rgb[i]));
      assert.ok(distance >= 40, `${theme}: attention vs ${other} is ${distance.toFixed(1)}`);
    }
  }
});

// The footer needs hex values (it mixes them), so it keeps copies of two roles.
test('the footer colours match the tokens', () => {
  const source = readFileSync(
    new URL('../../components/ui/shutter-glyph-footer.tsx', import.meta.url),
    'utf8',
  );
  const tokens = buildTokens();
  for (const theme of THEMES) {
    const copy = source.match(
      new RegExp(`${theme}: \\{ background: "(#[0-9a-f]{6})", ink: "(#[0-9a-f]{6})" \\}`),
    );
    assert.deepEqual(copy?.slice(1), [
      tokens[theme]['md-sys-color-surface-container-low'],
      tokens[theme]['md-sys-color-on-surface'],
    ]);
  }
});
