import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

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

test("brand primary keeps the seed's indigo", () => {
  const primary = channels(buildTokens().light['md-sys-color-primary']);
  channels('#3d5afe').forEach((seed, i) => {
    assert.ok(Math.abs(primary[i] - seed) <= 6, `channel ${i}: ${primary[i]} vs ${seed}`);
  });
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
  const accentSurfaces = ['surface', 'surface-container-low', 'surface-container'];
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
