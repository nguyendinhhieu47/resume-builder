/**
 * @file template-specs.ts
 * @description Data-driven layout, header, sidebar, heading, and palette specifications
 * for all 32 EzCV templates: 8 classic EzCV layouts, 18 Reactive Resume ports,
 * and 6 original creative designs.
 *
 * Pure TypeScript module (zero React/DOM/`@/` imports) so both Next.js and Node tests
 * can import it directly.
 */

export type TemplateLayoutMode = 'single' | 'two-col' | 'labeled-rows' | 'ruled-grid';
export type TemplateHeaderPlacement = 'full-width' | 'main-only' | 'sidebar-only';
export type TemplateHeaderStyle =
  | 'classic-centered'
  | 'classic-left'
  | 'accent-left-bar'
  | 'solid-band'
  | 'tinted-band'
  | 'editorial-kicker'
  | 'split-row'
  | 'boxed-grid'
  | 'terminal'
  | 'swiss-bold';

export type TemplateSidebarStyle =
  | 'none'
  | 'plain'
  | 'tinted'
  | 'solid-primary'
  | 'solid-dark'
  | 'bordered';

export type TemplateHeadingStyle =
  | 'underline'
  | 'double-underline'
  | 'centered-rule'
  | 'left-bar'
  | 'solid-bar'
  | 'card-legend'
  | 'top-rule'
  | 'pill-badge'
  | 'numbered'
  | 'terminal'
  | 'clean';

export type TemplateSectionDecoration = 'none' | 'timeline' | 'card' | 'grid-cells';
export type TemplateSkillStyle = 'inline' | 'pills' | 'compact-grid' | 'bars' | 'dots';
export type TemplateSummaryStyle = 'normal' | 'standfirst' | 'tinted-card' | 'left-quote';

export type SkillProficiencyKey = 'beginner' | 'intermediate' | 'advanced' | 'expert';

const PROFICIENCY_LEVEL_MAP: Record<SkillProficiencyKey, number> = {
  beginner: 2,
  intermediate: 3,
  advanced: 4,
  expert: 5,
};

const LEVEL_LABEL_MAP: Record<number, string> = {
  1: 'Beginner',
  2: 'Beginner',
  3: 'Intermediate',
  4: 'Advanced',
  5: 'Expert',
};

/** Maps a named skill proficiency level to a 1–5 numeric scale. */
export function proficiencyToLevel(proficiency?: SkillProficiencyKey): number {
  if (!proficiency) return 4;
  return PROFICIENCY_LEVEL_MAP[proficiency] ?? 4;
}

/** Maps a 1–5 numeric skill level back to the named proficiency enum. */
export function levelToProficiency(level: number): SkillProficiencyKey {
  if (level <= 2) return 'beginner';
  if (level === 3) return 'intermediate';
  if (level === 4) return 'advanced';
  return 'expert';
}

/**
 * Resolves a skill's normalized 1–5 level, percentage (20–100), and display label,
 * preferring an explicit positive `level` and falling back to `proficiency`.
 */
export function resolveSkillLevel(skill: {
  level?: number;
  proficiency?: SkillProficiencyKey;
}): { level: number; percent: number; label: string } {
  const rawLevel =
    typeof skill.level === 'number' && Number.isFinite(skill.level) && skill.level > 0
      ? Math.round(skill.level)
      : proficiencyToLevel(skill.proficiency);
  const level = Math.max(1, Math.min(5, rawLevel));
  return {
    level,
    percent: level * 20,
    label: LEVEL_LABEL_MAP[level] ?? 'Advanced',
  };
}

export interface TemplateColors {
  pageBg: string;
  bodyInk: string;
  subInk: string;
  contactInk: string;
  chromeInk: string;
  chromeRule: string;
  nameInk: string;
  accent: string;
  accentSoft: string;
  rule: string;
  headerBg?: string;
  headerInk?: string;
  sidebarBg?: string;
  sidebarInk?: string;
  sidebarSubInk?: string;
}

export interface TemplateStyleSpec {
  id: string;
  columns: 1 | 2;
  defaultSidebarSide: 'left' | 'right';
  sidebarWidthPct: number;
  layoutMode: TemplateLayoutMode;
  headerPlacement: TemplateHeaderPlacement;
  headerStyle: TemplateHeaderStyle;
  sidebarStyle: TemplateSidebarStyle;
  headingStyle: TemplateHeadingStyle;
  sectionDecoration: TemplateSectionDecoration;
  skillStyle: TemplateSkillStyle;
  summaryStyle: TemplateSummaryStyle;
  pageTopBarWidth?: number;
  isDarkPaper: boolean;
  defaultFont: 'serif' | 'sans' | 'mono';
  defaultLineHeight: number;
  defaultMarginMm: number;
  defaultBaseFontSize: number;
  colors: TemplateColors;
}

const HEX6_RE = /^#[0-9a-fA-F]{6}$/;

function parseHexRgb(hex: string): [number, number, number] {
  const normalized = HEX6_RE.test(hex) ? hex.slice(1) : '111827';
  return [
    parseInt(normalized.slice(0, 2), 16),
    parseInt(normalized.slice(2, 4), 16),
    parseInt(normalized.slice(4, 6), 16),
  ];
}

function toHexByte(n: number): string {
  return Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
}

/** Smoothly mixes two 6-digit hex colors (`weightA` in [0, 1]). */
export function mixHex(hexA: string, hexB: string, weightA: number): string {
  const [r1, g1, b1] = parseHexRgb(hexA);
  const [r2, g2, b2] = parseHexRgb(hexB);
  const w = Math.max(0, Math.min(1, weightA));
  return `#${toHexByte(r1 * w + r2 * (1 - w))}${toHexByte(g1 * w + g2 * (1 - w))}${toHexByte(b1 * w + b2 * (1 - w))}`;
}

/** Returns true when `hex` has high relative luminance so dark ink reads best on it. */
export function isLightHex(hex: string): boolean {
  const [r, g, b] = parseHexRgb(hex);
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return lum > 0.62;
}

const LIGHT_PAPER_BASE = {
  pageBg: '#ffffff',
  bodyInk: '#111827',
  subInk: '#4b5563',
  contactInk: '#374151',
  chromeInk: '#6b7280',
  chromeRule: '#e5e7eb',
};

function lightColors(
  accent: string,
  overrides: Partial<TemplateColors> = {}
): TemplateColors {
  return {
    ...LIGHT_PAPER_BASE,
    nameInk: accent,
    accent,
    accentSoft: mixHex(accent, '#ffffff', 0.12),
    rule: mixHex(accent, '#ffffff', 0.35),
    ...overrides,
  };
}

export const TEMPLATE_SPECS: Record<string, TemplateStyleSpec> = {
  /* ── 8 Existing EzCV Classics (Backward Compatible) ──────────────── */
  'harvard-ats-clean': {
    id: 'harvard-ats-clean',
    columns: 1,
    defaultSidebarSide: 'left',
    sidebarWidthPct: 33,
    layoutMode: 'single',
    headerPlacement: 'full-width',
    headerStyle: 'classic-centered',
    sidebarStyle: 'none',
    headingStyle: 'underline',
    sectionDecoration: 'none',
    skillStyle: 'inline',
    summaryStyle: 'normal',
    isDarkPaper: false,
    defaultFont: 'serif',
    defaultLineHeight: 1.38,
    defaultMarginMm: 16,
    defaultBaseFontSize: 10.5,
    colors: lightColors('#111827', { rule: '#111827' }),
  },
  'tech-minimal': {
    id: 'tech-minimal',
    columns: 1,
    defaultSidebarSide: 'left',
    sidebarWidthPct: 33,
    layoutMode: 'single',
    headerPlacement: 'full-width',
    headerStyle: 'accent-left-bar',
    sidebarStyle: 'none',
    headingStyle: 'underline',
    sectionDecoration: 'none',
    skillStyle: 'inline',
    summaryStyle: 'normal',
    isDarkPaper: false,
    defaultFont: 'sans',
    defaultLineHeight: 1.38,
    defaultMarginMm: 16,
    defaultBaseFontSize: 10.5,
    colors: lightColors('#0369a1', {
      nameInk: '#0f172a',
      rule: '#bae6fd',
      headerBg: '#0284c7',
    }),
  },
  'terminal-noir': {
    id: 'terminal-noir',
    columns: 1,
    defaultSidebarSide: 'left',
    sidebarWidthPct: 33,
    layoutMode: 'single',
    headerPlacement: 'full-width',
    headerStyle: 'terminal',
    sidebarStyle: 'none',
    headingStyle: 'terminal',
    sectionDecoration: 'none',
    skillStyle: 'inline',
    summaryStyle: 'normal',
    isDarkPaper: true,
    defaultFont: 'mono',
    defaultLineHeight: 1.38,
    defaultMarginMm: 16,
    defaultBaseFontSize: 10,
    colors: {
      pageBg: '#0a0f18',
      bodyInk: '#10b981',
      subInk: '#34d399',
      contactInk: '#6ee7b7',
      chromeInk: '#34d399',
      chromeRule: '#059669',
      nameInk: '#10b981',
      accent: '#10b981',
      accentSoft: '#064e3b',
      rule: '#059669',
    },
  },
  'executive-serif': {
    id: 'executive-serif',
    columns: 1,
    defaultSidebarSide: 'left',
    sidebarWidthPct: 33,
    layoutMode: 'single',
    headerPlacement: 'full-width',
    headerStyle: 'classic-centered',
    sidebarStyle: 'none',
    headingStyle: 'centered-rule',
    sectionDecoration: 'none',
    skillStyle: 'inline',
    summaryStyle: 'left-quote',
    isDarkPaper: false,
    defaultFont: 'serif',
    defaultLineHeight: 1.4,
    defaultMarginMm: 17,
    defaultBaseFontSize: 10.5,
    colors: lightColors('#4c1d95', { nameInk: '#3b0764', rule: '#d8b4fe' }),
  },
  'compact-dense': {
    id: 'compact-dense',
    columns: 1,
    defaultSidebarSide: 'left',
    sidebarWidthPct: 33,
    layoutMode: 'single',
    headerPlacement: 'full-width',
    headerStyle: 'split-row',
    sidebarStyle: 'none',
    headingStyle: 'underline',
    sectionDecoration: 'none',
    skillStyle: 'compact-grid',
    summaryStyle: 'normal',
    isDarkPaper: false,
    defaultFont: 'sans',
    defaultLineHeight: 1.26,
    defaultMarginMm: 12,
    defaultBaseFontSize: 9.5,
    colors: lightColors('#9a3412', { nameInk: '#111827', rule: '#fdba74' }),
  },
  'modern-split': {
    id: 'modern-split',
    columns: 2,
    defaultSidebarSide: 'left',
    sidebarWidthPct: 33,
    layoutMode: 'two-col',
    headerPlacement: 'full-width',
    headerStyle: 'classic-left',
    sidebarStyle: 'tinted',
    headingStyle: 'left-bar',
    sectionDecoration: 'none',
    skillStyle: 'bars',
    summaryStyle: 'normal',
    isDarkPaper: false,
    defaultFont: 'sans',
    defaultLineHeight: 1.36,
    defaultMarginMm: 15,
    defaultBaseFontSize: 10,
    colors: lightColors('#4338ca', {
      nameInk: '#1e1b4b',
      rule: '#c7d2fe',
      sidebarBg: '#eef2ff',
      sidebarInk: '#1e1b4b',
      sidebarSubInk: '#4338ca',
    }),
  },
  'corporate-clean': {
    id: 'corporate-clean',
    columns: 2,
    defaultSidebarSide: 'left',
    sidebarWidthPct: 33,
    layoutMode: 'two-col',
    headerPlacement: 'full-width',
    headerStyle: 'classic-left',
    sidebarStyle: 'bordered',
    headingStyle: 'underline',
    sectionDecoration: 'none',
    skillStyle: 'inline',
    summaryStyle: 'normal',
    isDarkPaper: false,
    defaultFont: 'sans',
    defaultLineHeight: 1.36,
    defaultMarginMm: 15,
    defaultBaseFontSize: 10,
    colors: lightColors('#047857', {
      nameInk: '#064e3b',
      rule: '#a7f3d0',
      sidebarBg: '#ffffff',
      sidebarInk: '#111827',
      sidebarSubInk: '#4b5563',
    }),
  },
  'editorial-kicker': {
    id: 'editorial-kicker',
    columns: 1,
    defaultSidebarSide: 'left',
    sidebarWidthPct: 33,
    layoutMode: 'single',
    headerPlacement: 'full-width',
    headerStyle: 'editorial-kicker',
    sidebarStyle: 'none',
    headingStyle: 'clean',
    sectionDecoration: 'none',
    skillStyle: 'inline',
    summaryStyle: 'standfirst',
    isDarkPaper: false,
    defaultFont: 'serif',
    defaultLineHeight: 1.4,
    defaultMarginMm: 17,
    defaultBaseFontSize: 10.5,
    colors: lightColors('#b45309', { nameInk: '#111827', rule: '#fde68a' }),
  },

  /* ── 18 Reactive Resume Ports ─────────────────────────────────────── */
  azurill: {
    id: 'azurill',
    columns: 2,
    defaultSidebarSide: 'left',
    sidebarWidthPct: 33,
    layoutMode: 'two-col',
    headerPlacement: 'full-width',
    headerStyle: 'classic-centered',
    sidebarStyle: 'plain',
    headingStyle: 'underline',
    sectionDecoration: 'timeline',
    skillStyle: 'dots',
    summaryStyle: 'normal',
    isDarkPaper: false,
    defaultFont: 'sans',
    defaultLineHeight: 1.36,
    defaultMarginMm: 15,
    defaultBaseFontSize: 10,
    colors: lightColors('#0284c7', { nameInk: '#0c4a6e', rule: '#bae6fd' }),
  },
  bronzor: {
    id: 'bronzor',
    columns: 1,
    defaultSidebarSide: 'left',
    sidebarWidthPct: 26,
    layoutMode: 'labeled-rows',
    headerPlacement: 'full-width',
    headerStyle: 'classic-centered',
    sidebarStyle: 'none',
    headingStyle: 'top-rule',
    sectionDecoration: 'none',
    skillStyle: 'inline',
    summaryStyle: 'normal',
    isDarkPaper: false,
    defaultFont: 'sans',
    defaultLineHeight: 1.35,
    defaultMarginMm: 15,
    defaultBaseFontSize: 10,
    colors: lightColors('#334155', { nameInk: '#0f172a', rule: '#334155' }),
  },
  chikorita: {
    id: 'chikorita',
    columns: 2,
    defaultSidebarSide: 'right',
    sidebarWidthPct: 34,
    layoutMode: 'two-col',
    headerPlacement: 'main-only',
    headerStyle: 'classic-left',
    sidebarStyle: 'solid-primary',
    headingStyle: 'underline',
    sectionDecoration: 'none',
    skillStyle: 'bars',
    summaryStyle: 'normal',
    isDarkPaper: false,
    defaultFont: 'sans',
    defaultLineHeight: 1.36,
    defaultMarginMm: 15,
    defaultBaseFontSize: 10,
    colors: lightColors('#15803d', {
      nameInk: '#14532d',
      rule: '#86efac',
      sidebarBg: '#15803d',
      sidebarInk: '#ffffff',
      sidebarSubInk: '#dcfce7',
    }),
  },
  ditgar: {
    id: 'ditgar',
    columns: 2,
    defaultSidebarSide: 'left',
    sidebarWidthPct: 34,
    layoutMode: 'two-col',
    headerPlacement: 'sidebar-only',
    headerStyle: 'classic-left',
    sidebarStyle: 'tinted',
    headingStyle: 'left-bar',
    sectionDecoration: 'none',
    skillStyle: 'compact-grid',
    summaryStyle: 'normal',
    isDarkPaper: false,
    defaultFont: 'sans',
    defaultLineHeight: 1.35,
    defaultMarginMm: 14,
    defaultBaseFontSize: 10,
    colors: lightColors('#0f766e', {
      nameInk: '#134e4a',
      rule: '#99f6e4',
      sidebarBg: '#ccfbf1',
      sidebarInk: '#134e4a',
      sidebarSubInk: '#0f766e',
    }),
  },
  ditto: {
    id: 'ditto',
    columns: 2,
    defaultSidebarSide: 'left',
    sidebarWidthPct: 33,
    layoutMode: 'two-col',
    headerPlacement: 'full-width',
    headerStyle: 'solid-band',
    sidebarStyle: 'plain',
    headingStyle: 'underline',
    sectionDecoration: 'none',
    skillStyle: 'inline',
    summaryStyle: 'normal',
    isDarkPaper: false,
    defaultFont: 'sans',
    defaultLineHeight: 1.35,
    defaultMarginMm: 15,
    defaultBaseFontSize: 10,
    colors: lightColors('#1d4ed8', {
      nameInk: '#ffffff',
      rule: '#bfdbfe',
      headerBg: '#1d4ed8',
      headerInk: '#ffffff',
    }),
  },
  gengar: {
    id: 'gengar',
    columns: 2,
    defaultSidebarSide: 'left',
    sidebarWidthPct: 34,
    layoutMode: 'two-col',
    headerPlacement: 'sidebar-only',
    headerStyle: 'solid-band',
    sidebarStyle: 'tinted',
    headingStyle: 'underline',
    sectionDecoration: 'none',
    skillStyle: 'pills',
    summaryStyle: 'tinted-card',
    isDarkPaper: false,
    defaultFont: 'sans',
    defaultLineHeight: 1.36,
    defaultMarginMm: 14,
    defaultBaseFontSize: 10,
    colors: lightColors('#4338ca', {
      nameInk: '#ffffff',
      rule: '#c7d2fe',
      headerBg: '#4338ca',
      headerInk: '#ffffff',
      sidebarBg: '#e0e7ff',
      sidebarInk: '#1e1b4b',
      sidebarSubInk: '#4338ca',
    }),
  },
  glalie: {
    id: 'glalie',
    columns: 2,
    defaultSidebarSide: 'left',
    sidebarWidthPct: 34,
    layoutMode: 'two-col',
    headerPlacement: 'sidebar-only',
    headerStyle: 'classic-centered',
    sidebarStyle: 'tinted',
    headingStyle: 'clean',
    sectionDecoration: 'none',
    skillStyle: 'inline',
    summaryStyle: 'normal',
    isDarkPaper: false,
    defaultFont: 'sans',
    defaultLineHeight: 1.38,
    defaultMarginMm: 15,
    defaultBaseFontSize: 10,
    colors: lightColors('#475569', {
      nameInk: '#0f172a',
      rule: '#cbd5e1',
      sidebarBg: '#f1f5f9',
      sidebarInk: '#0f172a',
      sidebarSubInk: '#475569',
    }),
  },
  kakuna: {
    id: 'kakuna',
    columns: 1,
    defaultSidebarSide: 'left',
    sidebarWidthPct: 33,
    layoutMode: 'single',
    headerPlacement: 'full-width',
    headerStyle: 'accent-left-bar',
    sidebarStyle: 'none',
    headingStyle: 'centered-rule',
    sectionDecoration: 'none',
    skillStyle: 'inline',
    summaryStyle: 'normal',
    isDarkPaper: false,
    defaultFont: 'sans',
    defaultLineHeight: 1.32,
    defaultMarginMm: 13,
    defaultBaseFontSize: 10,
    colors: lightColors('#be185d', { nameInk: '#831843', rule: '#fbcfe8' }),
  },
  lapras: {
    id: 'lapras',
    columns: 1,
    defaultSidebarSide: 'left',
    sidebarWidthPct: 33,
    layoutMode: 'single',
    headerPlacement: 'full-width',
    headerStyle: 'classic-left',
    sidebarStyle: 'none',
    headingStyle: 'card-legend',
    sectionDecoration: 'card',
    skillStyle: 'inline',
    summaryStyle: 'normal',
    isDarkPaper: false,
    defaultFont: 'sans',
    defaultLineHeight: 1.36,
    defaultMarginMm: 15,
    defaultBaseFontSize: 10,
    colors: lightColors('#1e40af', { nameInk: '#1e3a8a', rule: '#cbd5e1' }),
  },
  leafish: {
    id: 'leafish',
    columns: 2,
    defaultSidebarSide: 'right',
    sidebarWidthPct: 34,
    layoutMode: 'two-col',
    headerPlacement: 'full-width',
    headerStyle: 'tinted-band',
    sidebarStyle: 'tinted',
    headingStyle: 'underline',
    sectionDecoration: 'none',
    skillStyle: 'inline',
    summaryStyle: 'normal',
    isDarkPaper: false,
    defaultFont: 'sans',
    defaultLineHeight: 1.36,
    defaultMarginMm: 15,
    defaultBaseFontSize: 10,
    colors: lightColors('#3f6212', {
      nameInk: '#365314',
      rule: '#bef264',
      headerBg: '#ecfccb',
      headerInk: '#365314',
      sidebarBg: '#f7fee7',
      sidebarInk: '#1a2e05',
      sidebarSubInk: '#3f6212',
    }),
  },
  meowth: {
    id: 'meowth',
    columns: 1,
    defaultSidebarSide: 'left',
    sidebarWidthPct: 33,
    layoutMode: 'single',
    headerPlacement: 'full-width',
    headerStyle: 'split-row',
    sidebarStyle: 'none',
    headingStyle: 'underline',
    sectionDecoration: 'none',
    skillStyle: 'inline',
    summaryStyle: 'normal',
    isDarkPaper: false,
    defaultFont: 'sans',
    defaultLineHeight: 1.3,
    defaultMarginMm: 13,
    defaultBaseFontSize: 9.5,
    colors: lightColors('#991b1b', { nameInk: '#7f1d1d', rule: '#991b1b' }),
  },
  onyx: {
    id: 'onyx',
    columns: 1,
    defaultSidebarSide: 'left',
    sidebarWidthPct: 33,
    layoutMode: 'single',
    headerPlacement: 'full-width',
    headerStyle: 'classic-left',
    sidebarStyle: 'none',
    headingStyle: 'underline',
    sectionDecoration: 'none',
    skillStyle: 'inline',
    summaryStyle: 'normal',
    isDarkPaper: false,
    defaultFont: 'sans',
    defaultLineHeight: 1.36,
    defaultMarginMm: 15,
    defaultBaseFontSize: 10,
    colors: lightColors('#0f172a', { rule: '#0f172a' }),
  },
  persian: {
    id: 'persian',
    columns: 1,
    defaultSidebarSide: 'left',
    sidebarWidthPct: 33,
    layoutMode: 'single',
    headerPlacement: 'full-width',
    headerStyle: 'classic-centered',
    sidebarStyle: 'none',
    headingStyle: 'double-underline',
    sectionDecoration: 'none',
    skillStyle: 'inline',
    summaryStyle: 'normal',
    isDarkPaper: false,
    defaultFont: 'serif',
    defaultLineHeight: 1.36,
    defaultMarginMm: 16,
    defaultBaseFontSize: 10.5,
    colors: lightColors('#111827', { rule: '#111827' }),
  },
  pikachu: {
    id: 'pikachu',
    columns: 2,
    defaultSidebarSide: 'left',
    sidebarWidthPct: 32,
    layoutMode: 'two-col',
    headerPlacement: 'main-only',
    headerStyle: 'solid-band',
    sidebarStyle: 'plain',
    headingStyle: 'underline',
    sectionDecoration: 'none',
    skillStyle: 'pills',
    summaryStyle: 'normal',
    isDarkPaper: false,
    defaultFont: 'sans',
    defaultLineHeight: 1.36,
    defaultMarginMm: 15,
    defaultBaseFontSize: 10,
    colors: lightColors('#d97706', {
      nameInk: '#ffffff',
      rule: '#fde68a',
      headerBg: '#d97706',
      headerInk: '#ffffff',
    }),
  },
  porygon: {
    id: 'porygon',
    columns: 1,
    defaultSidebarSide: 'left',
    sidebarWidthPct: 33,
    layoutMode: 'ruled-grid',
    headerPlacement: 'full-width',
    headerStyle: 'boxed-grid',
    sidebarStyle: 'none',
    headingStyle: 'solid-bar',
    sectionDecoration: 'grid-cells',
    skillStyle: 'inline',
    summaryStyle: 'normal',
    isDarkPaper: false,
    defaultFont: 'sans',
    defaultLineHeight: 1.3,
    defaultMarginMm: 13,
    defaultBaseFontSize: 9.5,
    colors: lightColors('#0369a1', {
      nameInk: '#0c4a6e',
      rule: '#bae6fd',
      headerBg: '#0369a1',
      headerInk: '#ffffff',
    }),
  },
  rhyhorn: {
    id: 'rhyhorn',
    columns: 1,
    defaultSidebarSide: 'left',
    sidebarWidthPct: 33,
    layoutMode: 'single',
    headerPlacement: 'full-width',
    headerStyle: 'classic-left',
    sidebarStyle: 'none',
    headingStyle: 'clean',
    sectionDecoration: 'none',
    skillStyle: 'inline',
    summaryStyle: 'normal',
    isDarkPaper: false,
    defaultFont: 'sans',
    defaultLineHeight: 1.44,
    defaultMarginMm: 18,
    defaultBaseFontSize: 10.5,
    colors: lightColors('#374151', { nameInk: '#111827', rule: '#d1d5db' }),
  },
  scizor: {
    id: 'scizor',
    columns: 1,
    defaultSidebarSide: 'left',
    sidebarWidthPct: 33,
    layoutMode: 'single',
    headerPlacement: 'full-width',
    headerStyle: 'classic-left',
    sidebarStyle: 'none',
    headingStyle: 'top-rule',
    sectionDecoration: 'none',
    skillStyle: 'inline',
    summaryStyle: 'normal',
    pageTopBarWidth: 6,
    isDarkPaper: false,
    defaultFont: 'sans',
    defaultLineHeight: 1.36,
    defaultMarginMm: 15,
    defaultBaseFontSize: 10,
    colors: lightColors('#dc2626', { nameInk: '#111827', rule: '#fca5a5' }),
  },
  smeargle: {
    id: 'smeargle',
    columns: 1,
    defaultSidebarSide: 'left',
    sidebarWidthPct: 33,
    layoutMode: 'single',
    headerPlacement: 'full-width',
    headerStyle: 'editorial-kicker',
    sidebarStyle: 'none',
    headingStyle: 'clean',
    sectionDecoration: 'none',
    skillStyle: 'inline',
    summaryStyle: 'standfirst',
    isDarkPaper: false,
    defaultFont: 'serif',
    defaultLineHeight: 1.42,
    defaultMarginMm: 17,
    defaultBaseFontSize: 10.5,
    colors: lightColors('#9f1239', { nameInk: '#111827', rule: '#fecdd3' }),
  },

  /* ── 6 Original Creative EzCV Studio Templates ──────────────────────── */
  'swiss-grid': {
    id: 'swiss-grid',
    columns: 2,
    defaultSidebarSide: 'left',
    sidebarWidthPct: 33,
    layoutMode: 'two-col',
    headerPlacement: 'full-width',
    headerStyle: 'swiss-bold',
    sidebarStyle: 'bordered',
    headingStyle: 'numbered',
    sectionDecoration: 'none',
    skillStyle: 'pills',
    summaryStyle: 'normal',
    pageTopBarWidth: 6,
    isDarkPaper: false,
    defaultFont: 'sans',
    defaultLineHeight: 1.34,
    defaultMarginMm: 14,
    defaultBaseFontSize: 10,
    colors: lightColors('#dc2626', {
      nameInk: '#09090b',
      rule: '#09090b',
      sidebarBg: '#ffffff',
      sidebarInk: '#09090b',
      sidebarSubInk: '#52525b',
    }),
  },
  'monolith-dark': {
    id: 'monolith-dark',
    columns: 2,
    defaultSidebarSide: 'left',
    sidebarWidthPct: 34,
    layoutMode: 'two-col',
    headerPlacement: 'sidebar-only',
    headerStyle: 'classic-left',
    sidebarStyle: 'solid-dark',
    headingStyle: 'underline',
    sectionDecoration: 'none',
    skillStyle: 'dots',
    summaryStyle: 'left-quote',
    isDarkPaper: true,
    defaultFont: 'sans',
    defaultLineHeight: 1.38,
    defaultMarginMm: 15,
    defaultBaseFontSize: 10,
    colors: {
      pageBg: '#111113',
      bodyInk: '#f4f4f5',
      subInk: '#a1a1aa',
      contactInk: '#d4d4d8',
      chromeInk: '#a1a1aa',
      chromeRule: '#27272a',
      nameInk: '#ffffff',
      accent: '#d4af37',
      accentSoft: '#27241a',
      rule: '#d4af37',
      sidebarBg: '#18181b',
      sidebarInk: '#ffffff',
      sidebarSubInk: '#d4af37',
    },
  },
  'ribbon-creative': {
    id: 'ribbon-creative',
    columns: 2,
    defaultSidebarSide: 'left',
    sidebarWidthPct: 33,
    layoutMode: 'two-col',
    headerPlacement: 'full-width',
    headerStyle: 'solid-band',
    sidebarStyle: 'plain',
    headingStyle: 'pill-badge',
    sectionDecoration: 'none',
    skillStyle: 'bars',
    summaryStyle: 'normal',
    isDarkPaper: false,
    defaultFont: 'sans',
    defaultLineHeight: 1.36,
    defaultMarginMm: 14,
    defaultBaseFontSize: 10,
    colors: lightColors('#ea580c', {
      nameInk: '#ffffff',
      rule: '#fed7aa',
      headerBg: '#18181b',
      headerInk: '#ffffff',
    }),
  },
  'timeline-atlas': {
    id: 'timeline-atlas',
    columns: 1,
    defaultSidebarSide: 'left',
    sidebarWidthPct: 33,
    layoutMode: 'single',
    headerPlacement: 'full-width',
    headerStyle: 'accent-left-bar',
    sidebarStyle: 'none',
    headingStyle: 'left-bar',
    sectionDecoration: 'timeline',
    skillStyle: 'pills',
    summaryStyle: 'normal',
    isDarkPaper: false,
    defaultFont: 'sans',
    defaultLineHeight: 1.36,
    defaultMarginMm: 15,
    defaultBaseFontSize: 10,
    colors: lightColors('#4f46e5', { nameInk: '#1e1b4b', rule: '#4f46e5' }),
  },
  'brutalist-mono': {
    id: 'brutalist-mono',
    columns: 1,
    defaultSidebarSide: 'left',
    sidebarWidthPct: 33,
    layoutMode: 'single',
    headerPlacement: 'full-width',
    headerStyle: 'boxed-grid',
    sidebarStyle: 'none',
    headingStyle: 'left-bar',
    sectionDecoration: 'card',
    skillStyle: 'pills',
    summaryStyle: 'normal',
    isDarkPaper: false,
    defaultFont: 'mono',
    defaultLineHeight: 1.34,
    defaultMarginMm: 14,
    defaultBaseFontSize: 9.5,
    colors: {
      pageBg: '#fdfbf7',
      bodyInk: '#09090b',
      subInk: '#3f3f46',
      contactInk: '#18181b',
      chromeInk: '#52525b',
      chromeRule: '#d4d4d8',
      nameInk: '#09090b',
      accent: '#09090b',
      accentSoft: '#f4f4f5',
      rule: '#09090b',
    },
  },
  'nordic-pastel': {
    id: 'nordic-pastel',
    columns: 2,
    defaultSidebarSide: 'right',
    sidebarWidthPct: 34,
    layoutMode: 'two-col',
    headerPlacement: 'full-width',
    headerStyle: 'classic-left',
    sidebarStyle: 'tinted',
    headingStyle: 'pill-badge',
    sectionDecoration: 'none',
    skillStyle: 'dots',
    summaryStyle: 'normal',
    isDarkPaper: false,
    defaultFont: 'sans',
    defaultLineHeight: 1.38,
    defaultMarginMm: 15,
    defaultBaseFontSize: 10,
    colors: {
      pageBg: '#faf9f6',
      bodyInk: '#292524',
      subInk: '#57534e',
      contactInk: '#44403c',
      chromeInk: '#78716c',
      chromeRule: '#e7e5e4',
      nameInk: '#9a3412',
      accent: '#c2410c',
      accentSoft: '#ffedd5',
      rule: '#fed7aa',
      sidebarBg: '#f3efe9',
      sidebarInk: '#292524',
      sidebarSubInk: '#9a3412',
    },
  },
};

export const ALL_TEMPLATE_SPEC_IDS = Object.keys(TEMPLATE_SPECS);

export function getTemplateSpec(id?: string | null): TemplateStyleSpec {
  if (id && id in TEMPLATE_SPECS) {
    return TEMPLATE_SPECS[id];
  }
  return TEMPLATE_SPECS['harvard-ats-clean'];
}
