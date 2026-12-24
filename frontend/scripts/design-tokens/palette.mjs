/**
 * Material 3 colour tokens for EzCV: seed colours, the role table and CSS rendering.
 * Pure (no file access). `npm run tokens` writes the result to src/styles/tokens.generated.css.
 *
 * @material/material-color-utilities is pinned to exactly 0.3.0: the ESM build of 0.4.0 has
 * extensionless relative imports that plain Node cannot resolve.
 */
import {
  argbFromHex,
  Hct,
  hexFromArgb,
  TonalPalette,
} from '@material/material-color-utilities';

/** `chroma: null` keeps the seed's own chroma. */
export const SEEDS = {
  primary: { seed: '#3D5AFE', chroma: null },
  secondary: { seed: '#3D5AFE', chroma: 24 },
  tertiary: { seed: '#7A4596', chroma: null },
  neutral: { seed: '#3D5AFE', chroma: 5 },
  'neutral-variant': { seed: '#3D5AFE', chroma: 9 },
  error: { seed: '#BA1A1A', chroma: null },
  success: { seed: '#4A5C00', chroma: null },
  warning: { seed: '#7B4F00', chroma: null },
  attention: { seed: '#C2410C', chroma: 60 },
  progress: { seed: '#00897B', chroma: 36 },
  closed: { seed: '#A86A75', chroma: 14 },
};

const REF_TONES = [
  0, 4, 6, 10, 12, 17, 20, 22, 24, 30, 35, 37, 40, 50, 60, 70, 80, 87, 90, 92, 94, 95, 96, 98, 99, 100,
];

/** @typedef {{ palette: keyof typeof SEEDS, light: number, dark: number }} ToneRole */
/** @typedef {{ alias: string }} AliasRole */

/**
 * @param {keyof typeof SEEDS} palette
 * @param {number} light
 * @param {number} dark
 * @returns {ToneRole}
 */
const role = (palette, light, dark) => ({ palette, light, dark });

/** @param {'secondary' | 'tertiary' | 'error'} name */
const accentRoles = (name) => ({
  [name]: role(name, 40, 80),
  [`on-${name}`]: role(name, 100, 20),
  [`${name}-container`]: role(name, 90, 30),
  [`on-${name}-container`]: role(name, 10, 90),
});

/**
 * @param {'success' | 'warning' | 'attention' | 'progress' | 'closed'} name
 * @param {number} [containerLight]
 */
const statusRoles = (name, containerLight = 90) => ({
  [`status-${name}`]: role(name, 35, 80),
  [`on-status-${name}`]: role(name, 100, 20),
  [`status-${name}-container`]: role(name, containerLight, 30),
  [`on-status-${name}-container`]: role(name, 10, 90),
});

/**
 * @param {string} name
 * @param {string} target
 */
const statusAliases = (name, target) => ({
  [`status-${name}`]: { alias: target },
  [`on-status-${name}`]: { alias: `on-${target}` },
  [`status-${name}-container`]: { alias: `${target}-container` },
  [`on-status-${name}-container`]: { alias: `on-${target}-container` },
});

/** @type {Record<string, ToneRole | AliasRole>} */
export const ROLES = {
  // Light tone is 37, not the seed's own 46: primary and error are text on every surface up to
  // surface-container-highest (text buttons in dialogs, field labels), and on the hover, focus and
  // press layers over them.
  primary: role('primary', 37, 80),
  'on-primary': role('primary', 100, 20),
  'primary-container': role('primary', 90, 30),
  'on-primary-container': role('primary', 10, 90),
  'inverse-primary': role('primary', 80, 37),

  ...accentRoles('secondary'),
  ...accentRoles('tertiary'),
  ...accentRoles('error'),
  error: role('error', 37, 80),

  surface: role('neutral', 98, 6),
  'surface-dim': role('neutral', 87, 6),
  'surface-bright': role('neutral', 98, 24),
  'surface-container-lowest': role('neutral', 100, 4),
  'surface-container-low': role('neutral', 96, 10),
  'surface-container': role('neutral', 94, 12),
  'surface-container-high': role('neutral', 92, 17),
  'surface-container-highest': role('neutral', 90, 22),
  'on-surface': role('neutral', 10, 90),
  'inverse-surface': role('neutral', 20, 90),
  'inverse-on-surface': role('neutral', 95, 20),
  scrim: role('neutral', 0, 0),
  shadow: role('neutral', 0, 0),

  'on-surface-variant': role('neutral-variant', 30, 80),
  // EzCV extension: third-level text that still passes AA.
  'on-surface-muted': role('neutral-variant', 42, 65),
  outline: role('neutral-variant', 50, 60),
  'outline-variant': role('neutral-variant', 80, 30),

  ...statusRoles('success'),
  ...statusRoles('warning'),
  // Deeper light container than the others, to read apart from warning's amber and error's pink.
  ...statusRoles('attention', 80),
  ...statusRoles('progress'),
  ...statusRoles('closed'),

  ...statusAliases('info', 'primary'),
  ...statusAliases('letter', 'tertiary'),
  // Not outline: as an accent on the surface containers it needs 4.5:1.
  'status-neutral': { alias: 'on-surface-muted' },
  'on-status-neutral': { alias: 'surface' },
  'status-neutral-container': { alias: 'surface-container-highest' },
  'on-status-neutral-container': { alias: 'on-surface-variant' },
};

const SURFACES = [
  'surface',
  'surface-container-lowest',
  'surface-container-low',
  'surface-container',
  'surface-container-high',
  'surface-container-highest',
];

const ACCENT_SURFACES = [
  'surface',
  'surface-container-low',
  'surface-container',
  'surface-container-high',
  'surface-container-highest',
];

const STATUS_ACCENTS = [
  'success',
  'warning',
  'attention',
  'progress',
  'closed',
  'info',
  'letter',
  'neutral',
].map((name) => `status-${name}`);

/**
 * @param {string} fg
 * @param {string} bg
 * @param {3 | 4.5} [min]
 */
const pair = (fg, bg, min = 4.5) => ({ fg, bg, min });

/** Foreground/background role pairs that must meet WCAG AA in both themes. */
export const CONTRAST_PAIRS = [
  // Every `on-X` role against its `X`.
  ...Object.keys(ROLES)
    .filter((name) => name.startsWith('on-') && name.slice(3) in ROLES)
    .map((name) => pair(name, name.slice(3))),
  pair('inverse-on-surface', 'inverse-surface'),
  ...['on-surface', 'on-surface-variant', 'on-surface-muted'].flatMap((fg) =>
    SURFACES.map((bg) => pair(fg, bg)),
  ),
  ...['primary', 'error', ...STATUS_ACCENTS].flatMap((fg) =>
    ACCENT_SURFACES.map((bg) => pair(fg, bg)),
  ),
  pair('outline', 'surface', 3),
];

/**
 * Builds every token. Keys have no `--` prefix; values are lower-case hex, aliases resolved.
 *
 * @param {typeof SEEDS} [seeds]
 */
export function buildTokens(seeds = SEEDS) {
  /** @type {Record<string, TonalPalette>} */
  const palettes = {};
  /** @type {Record<string, string>} */
  const ref = {};
  for (const [name, { seed, chroma }] of Object.entries(seeds)) {
    const hct = Hct.fromInt(argbFromHex(seed));
    palettes[name] = TonalPalette.fromHueAndChroma(hct.hue, chroma ?? hct.chroma);
    for (const tone of REF_TONES) {
      ref[`md-ref-palette-${name}${tone}`] = hexFromArgb(palettes[name].tone(tone));
    }
  }

  /** @param {'light' | 'dark'} theme */
  const resolve = (theme) =>
    Object.fromEntries(
      Object.entries(ROLES).map(([name, spec]) => {
        const source = /** @type {ToneRole} */ ('alias' in spec ? ROLES[spec.alias] : spec);
        return [`md-sys-color-${name}`, hexFromArgb(palettes[source.palette].tone(source[theme]))];
      }),
    );

  return { ref, light: resolve('light'), dark: resolve('dark') };
}

/**
 * Renders tokens as CSS. Aliases and reference tones are written as `var()` references.
 *
 * @param {ReturnType<typeof buildTokens>} tokens
 */
export function renderCss(tokens) {
  /**
   * @param {string} selector
   * @param {string[]} declarations
   */
  const block = (selector, declarations) =>
    `${selector} {\n${declarations.map((line) => `  ${line};\n`).join('')}}\n`;

  /** @param {'light' | 'dark'} theme */
  const themeDeclarations = (theme) => [
    `color-scheme: ${theme}`,
    ...Object.entries(ROLES).map(([name, spec]) => {
      const key = `md-sys-color-${name}`;
      let value = tokens[theme][key];
      if ('alias' in spec) value = `var(--md-sys-color-${spec.alias})`;
      else if (REF_TONES.includes(spec[theme])) {
        value = `var(--md-ref-palette-${spec.palette}${spec[theme]})`;
      }
      return `--${key}: ${value}`;
    }),
  ];

  return [
    '/* Generated by scripts/generate-tokens.mjs. Do not edit: run `npm run tokens`. */\n',
    block(
      ':root',
      Object.entries(tokens.ref).map(([key, value]) => `--${key}: ${value}`),
    ),
    block(':root,\n[data-theme="light"]', themeDeclarations('light')),
    block('[data-theme="dark"]', themeDeclarations('dark')),
  ].join('\n');
}
