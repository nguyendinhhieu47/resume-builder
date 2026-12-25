/**
 * The 14 photo templates (`photo-*`): coloured full-height sidebars, a photo,
 * contact rows with icons. Merged into `TEMPLATE_SPECS` by `template-specs.ts`.
 *
 * Pure module: runtime imports only from `template-colors.ts`.
 */

import type { ResumeSectionOrderKey } from '@/contracts/cv.contract';
import { lightColors, mixHex } from './template-colors.ts';
import type { TemplateColors, TemplateStyleSpec } from './template-specs.ts';

/** Template ids in catalog order. */
export const PHOTO_TEMPLATE_IDS = [
  'photo-sage',
  'photo-navy',
  'photo-teal',
  'photo-elegant',
  'photo-band',
  'photo-single',
  'photo-blush',
  'photo-sunrise',
  'photo-burgundy',
  'photo-timeline',
  'photo-graduate',
  'photo-lavender',
  'photo-minimal',
  'photo-twotone',
] as const;

export type PhotoTemplateId = (typeof PHOTO_TEMPLATE_IDS)[number];

export function isPhotoTemplate(id: string | null | undefined): boolean {
  return Boolean(id && (PHOTO_TEMPLATE_IDS as readonly string[]).includes(id));
}

/** Solid sidebar in the accent colour (same derivation as a user-picked colour). */
function solidSidebar(accent: string, overrides: Partial<TemplateColors> = {}): TemplateColors {
  return lightColors(accent, {
    sidebarBg: accent,
    sidebarInk: '#ffffff',
    sidebarSubInk: mixHex(accent, '#ffffff', 0.25),
    ...overrides,
  });
}

/** Light tinted sidebar (same derivation as a user-picked colour). */
function tintedSidebar(accent: string, overrides: Partial<TemplateColors> = {}): TemplateColors {
  return lightColors(accent, {
    sidebarBg: mixHex(accent, '#ffffff', 0.12),
    sidebarInk: mixHex(accent, '#09090b', 0.5),
    sidebarSubInk: accent,
    ...overrides,
  });
}

type PhotoSpecInput = Omit<
  TemplateStyleSpec,
  | 'id'
  | 'layoutMode'
  | 'sectionDecoration'
  | 'summaryStyle'
  | 'isDarkPaper'
  | 'defaultFont'
  | 'defaultLineHeight'
  | 'defaultMarginMm'
  | 'defaultBaseFontSize'
  | 'sidebarWidthPct'
  | 'defaultSidebarSide'
> &
  Partial<Pick<TemplateStyleSpec, 'sectionDecoration' | 'defaultFont' | 'sidebarWidthPct' | 'defaultSidebarSide' | 'defaultMarginMm'>>;

function photoSpec(id: PhotoTemplateId, input: PhotoSpecInput): TemplateStyleSpec {
  return {
    id,
    defaultSidebarSide: 'left',
    sidebarWidthPct: 34,
    layoutMode: input.columns === 2 ? 'two-col' : 'single',
    sectionDecoration: 'none',
    summaryStyle: 'normal',
    isDarkPaper: false,
    defaultFont: 'sans',
    defaultLineHeight: 1.38,
    defaultMarginMm: 13,
    defaultBaseFontSize: 10,
    ...input,
  };
}

const keys = (...k: ResumeSectionOrderKey[]): ResumeSectionOrderKey[] => k;

export const PHOTO_TEMPLATE_SPECS: Record<PhotoTemplateId, TemplateStyleSpec> = {
  'photo-sage': photoSpec('photo-sage', {
    columns: 2,
    sidebarWidthPct: 36,
    headerPlacement: 'sidebar-only',
    headerStyle: 'photo-sidebar-block',
    sidebarStyle: 'solid-primary',
    headingStyle: 'pill-rule',
    skillStyle: 'inline',
    sidebarBleed: true,
    sidebarSectionKeys: keys('education', 'skills', 'languages', 'interests'),
    contactStyle: 'icon-rows',
    defaultAvatarShape: 'circle',
    avatarSizePt: 86,
    colors: solidSidebar('#3f4a42'),
  }),
  'photo-navy': photoSpec('photo-navy', {
    columns: 2,
    sidebarWidthPct: 36,
    headerPlacement: 'sidebar-only',
    headerStyle: 'photo-sidebar-block',
    sidebarStyle: 'solid-primary',
    headingStyle: 'dot-badge',
    skillStyle: 'bars',
    sidebarBleed: true,
    sidebarSectionKeys: keys('summary', 'skills', 'languages', 'interests'),
    contactStyle: 'icon-rows',
    defaultAvatarShape: 'circle',
    avatarSizePt: 86,
    colors: solidSidebar('#1e2f45'),
  }),
  'photo-teal': photoSpec('photo-teal', {
    columns: 2,
    sidebarWidthPct: 36,
    headerPlacement: 'split',
    headerStyle: 'photo-split',
    sidebarStyle: 'solid-primary',
    headingStyle: 'solid-bar',
    skillStyle: 'stars',
    sidebarBleed: true,
    sidebarSectionKeys: keys('skills', 'languages', 'interests', 'certifications'),
    contactStyle: 'labelled',
    defaultAvatarShape: 'square',
    avatarSizePt: 104,
    nameUppercase: true,
    colors: solidSidebar('#2f7383', { sidebarSubInk: '#e4edf0' }),
  }),
  'photo-elegant': photoSpec('photo-elegant', {
    columns: 2,
    sidebarWidthPct: 32,
    headerPlacement: 'split',
    headerStyle: 'photo-split',
    sidebarStyle: 'bordered',
    headingStyle: 'trailing-rule',
    skillStyle: 'inline',
    sidebarSectionKeys: keys('education', 'skills', 'languages', 'references'),
    contactStyle: 'icon-rows',
    defaultAvatarShape: 'circle',
    avatarSizePt: 76,
    defaultMarginMm: 15,
    colors: lightColors('#6d9cc0', { nameInk: '#1f2937', headingInk: '#6a99bd' }),
  }),
  'photo-band': photoSpec('photo-band', {
    columns: 2,
    sidebarWidthPct: 34,
    headerPlacement: 'full-width',
    headerStyle: 'photo-band-overlap',
    sidebarStyle: 'solid-dark',
    headingStyle: 'trailing-rule',
    skillStyle: 'inline',
    sidebarBleed: true,
    sidebarSectionKeys: keys('education', 'skills', 'certifications', 'languages', 'interests'),
    contactStyle: 'icon-rows',
    defaultAvatarShape: 'circle',
    avatarSizePt: 78,
    colors: lightColors('#7f9a7e', {
      pageBg: '#f3f3f1',
      nameInk: '#ffffff',
      headingInk: '#769175',
      chromeInk: '#676e7c',
      sidebarBg: '#2d3540',
      sidebarInk: '#f3f4f6',
      sidebarSubInk: '#b5c9b4',
    }),
  }),
  'photo-single': photoSpec('photo-single', {
    columns: 1,
    headerPlacement: 'full-width',
    headerStyle: 'photo-row',
    sidebarStyle: 'none',
    headingStyle: 'underline',
    skillStyle: 'inline',
    defaultAvatarShape: 'circle',
    avatarSizePt: 64,
    defaultMarginMm: 15,
    colors: lightColors('#9b4d3a'),
  }),
  'photo-blush': photoSpec('photo-blush', {
    columns: 2,
    sidebarWidthPct: 35,
    headerPlacement: 'sidebar-only',
    headerStyle: 'photo-sidebar-stack',
    sidebarStyle: 'tinted',
    headingStyle: 'underline',
    skillStyle: 'pills',
    sidebarBleed: true,
    sidebarSectionKeys: keys('skills', 'languages', 'interests', 'certifications'),
    contactStyle: 'icon-rows',
    defaultAvatarShape: 'circle',
    avatarSizePt: 84,
    colors: tintedSidebar('#bb7081', { sidebarBg: '#f6e1e6', sidebarInk: '#3f2a30', sidebarSubInk: '#905562' }),
  }),
  'photo-sunrise': photoSpec('photo-sunrise', {
    columns: 2,
    sidebarWidthPct: 33,
    headerPlacement: 'full-width',
    headerStyle: 'photo-band-photo-left',
    sidebarStyle: 'bordered',
    headingStyle: 'clean',
    skillStyle: 'inline',
    sidebarSectionKeys: keys('skills', 'education', 'languages', 'certifications'),
    contactStyle: 'icon-inline',
    defaultAvatarShape: 'circle',
    avatarSizePt: 70,
    colors: lightColors('#e07a2f', { headerInk: '#291a10' }),
  }),
  'photo-burgundy': photoSpec('photo-burgundy', {
    columns: 2,
    defaultSidebarSide: 'right',
    sidebarWidthPct: 32,
    headerPlacement: 'split',
    headerStyle: 'photo-split',
    sidebarStyle: 'solid-primary',
    headingStyle: 'double-underline',
    skillStyle: 'inline',
    sidebarBleed: true,
    sidebarSectionKeys: keys('certifications', 'languages', 'skills', 'interests'),
    contactStyle: 'icon-rows',
    defaultAvatarShape: 'rounded',
    avatarSizePt: 86,
    defaultFont: 'serif',
    colors: solidSidebar('#6e1f2b'),
  }),
  'photo-timeline': photoSpec('photo-timeline', {
    columns: 1,
    headerPlacement: 'full-width',
    headerStyle: 'photo-row',
    sidebarStyle: 'none',
    headingStyle: 'underline',
    sectionDecoration: 'timeline',
    skillStyle: 'inline',
    defaultAvatarShape: 'circle',
    avatarSizePt: 60,
    defaultMarginMm: 15,
    colors: lightColors('#5b4fa8'),
  }),
  'photo-graduate': photoSpec('photo-graduate', {
    columns: 2,
    sidebarWidthPct: 35,
    headerPlacement: 'sidebar-only',
    headerStyle: 'photo-sidebar-block',
    sidebarStyle: 'solid-primary',
    headingStyle: 'clean',
    skillStyle: 'pills',
    sidebarBleed: true,
    sidebarSectionKeys: keys('skills', 'languages', 'certifications', 'interests'),
    contactStyle: 'icon-rows',
    defaultAvatarShape: 'circle',
    avatarSizePt: 84,
    colors: solidSidebar('#2a74bd', { sidebarSubInk: '#f6fafe' }),
  }),
  'photo-lavender': photoSpec('photo-lavender', {
    columns: 2,
    sidebarWidthPct: 33,
    headerPlacement: 'full-width',
    headerStyle: 'photo-two-weight',
    sidebarStyle: 'tinted',
    headingStyle: 'clean',
    skillStyle: 'dots',
    sidebarBleed: true,
    sidebarSectionKeys: keys('skills', 'languages', 'interests', 'certifications'),
    contactStyle: 'icon-rows',
    defaultAvatarShape: 'circle',
    avatarSizePt: 68,
    colors: tintedSidebar('#6b5aa6'),
  }),
  'photo-minimal': photoSpec('photo-minimal', {
    columns: 2,
    sidebarWidthPct: 31,
    headerPlacement: 'full-width',
    headerStyle: 'photo-centered',
    sidebarStyle: 'plain',
    headingStyle: 'trailing-rule',
    skillStyle: 'inline',
    sidebarSectionKeys: keys('education', 'certifications', 'skills', 'languages'),
    contactStyle: 'icon-inline',
    defaultAvatarShape: 'circle',
    avatarSizePt: 54,
    defaultMarginMm: 15,
    colors: lightColors('#555555', { nameInk: '#1f2937', rule: '#d4d4d4' }),
  }),
  'photo-twotone': photoSpec('photo-twotone', {
    columns: 2,
    defaultSidebarSide: 'right',
    sidebarWidthPct: 32,
    headerPlacement: 'full-width',
    headerStyle: 'photo-diagonal',
    sidebarStyle: 'tinted',
    headingStyle: 'underline-short',
    skillStyle: 'inline',
    sidebarBleed: true,
    sidebarSectionKeys: keys('education', 'skills', 'languages', 'certifications'),
    contactStyle: 'icon-inline',
    defaultAvatarShape: 'circle',
    avatarSizePt: 74,
    secondAccent: '#f2b84b',
    colors: tintedSidebar('#163a4a'),
  }),
};
