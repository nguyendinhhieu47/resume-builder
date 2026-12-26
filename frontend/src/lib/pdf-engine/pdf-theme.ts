/**
 * @file pdf-theme.ts
 * @description Palette and font resolution over `TEMPLATE_SPECS`, honoring user custom accent colors
 * and preserving dark-paper contrast for dark templates.
 */

import type { AppLocale } from '../../i18n/locales.ts';
import type { PdfFontCategory } from './forme-client';
import { getTemplateSpec, isLightHex, mixHex, type SkillProficiencyKey } from './template-specs.ts';
import { bestInk, channelDistance, contrastRatio, ensureContrast, readableInk, readableShade } from './template-colors.ts';
import { isPhotoTemplate } from './template-specs-photo.ts';

export interface ResumePdfLabels {
  docLang?: AppLocale;
  templateName?: string;
  summary?: string;
  objective?: string;
  experience?: string;
  education?: string;
  skills?: string;
  projects?: string;
  languages?: string;
  certifications?: string;
  awards?: string;
  volunteer?: string;
  interests?: string;
  references?: string;
  present?: string;
  technologies?: string;
  confidentialResume?: string;
  curriculumVitae?: string;
  pagePattern?: string;
  candidateFallback?: string;
  /** Where the name goes, in the builder only. */
  namePlaceholder?: string;
  genderMale?: string;
  genderFemale?: string;
  genderOther?: string;
  phoneLabel?: string;
  emailLabel?: string;
  dobLabel?: string;
  genderLabel?: string;
  addressLabel?: string;
  websiteLabel?: string;
  fluency?: Partial<Record<'native' | 'fluent' | 'professional' | 'intermediate' | 'elementary', string>>;
  skillLevels?: Record<SkillProficiencyKey, string>;
}

export interface PdfPalette {
  /** True when the person picked an accent of their own. */
  hasOwnAccent: boolean;
  pageBg: string;
  bodyInk: string;
  subInk: string;
  contactInk: string;
  chromeInk: string;
  chromeRule: string;
  nameInk: string;
  /** The accent itself, for lines and bands. */
  hdrRule: string;
  /** The accent as small text on the page. */
  accentInk: string;
  secTitleInk: string;
  /** The accent as bars, dots and heading bands. */
  accentFill: string;
  secRule: string;
  accentSoft: string;
  headerBg?: string;
  headerInk?: string;
  sidebarBg?: string;
  sidebarInk?: string;
  /** Small text of the side column in the accent or a tint of it. */
  sidebarSubInk?: string;
  /** The same colour for lines. */
  sidebarRule?: string;
  sidebarTitleInk: string;
  pillBg: string;
  pillInk: string;
}

/**
 * Ink placed on a sidebar, raised to 3:1 against it on photo templates so a very dark
 * or very light picked colour stays readable. Older templates keep their exact output.
 */
export function readableSidebarInk(templateId: string, ink: string, sidebarBg: string): string {
  return isPhotoTemplate(templateId) ? ensureContrast(ink, sidebarBg) : ink;
}

/** A pill in nearly the colour of the column behind it has no edge; white shows there. */
export function visiblePillBg(pillBg: string, columnBg: string): string {
  return channelDistance(pillBg, columnBg) < 12 ? '#ffffff' : pillBg;
}

/** `fill`, or `ink` where the fill cannot be told from the paper. For the bars and dots of headings. */
export function visibleFill(fill: string, ink: string, paper: string): string {
  return channelDistance(fill, paper) < 24 ? ink : fill;
}

/**
 * The filled part of a skill bar or dot row: the accent, or the heading's `ink` where the level could not be
 * read, in its nearest shade that is clear of the track (on dark paper the ink alone can fall just short).
 * The filled part has to stand out from the empty `track` next to it, and more from the paper than
 * the track does; an accent between the two, or on the far side of the paper, reads the wrong way round.
 */
export function skillFill(accent: string, ink: string, paper: string, track: string): string {
  const fromPaper = contrastRatio(accent, paper);
  const fromTrack = contrastRatio(accent, track);
  const isBeyondTrack = fromPaper > contrastRatio(track, paper) && fromPaper > fromTrack;
  return isBeyondTrack && fromTrack >= 2 ? accent : readableShade(ink, track, 2);
}

/** Photo headers with texts straight on the accent colour. */
const PHOTO_BAND_STYLES = new Set<string>(['photo-band-overlap', 'photo-band-photo-left', 'photo-diagonal']);

export function resolvePdfPalette(tpl: string, customColor?: string): PdfPalette {
  const spec = getTemplateSpec(tpl);
  const base = spec.colors;
  const hasCustom = Boolean(customColor && /^#[0-9a-fA-F]{6}$/.test(customColor));

  const accent = hasCustom && customColor ? customColor : base.accent;
  const accentSoft = spec.isDarkPaper
    ? mixHex(accent, base.pageBg, 0.22)
    : hasCustom && customColor
      ? mixHex(customColor, '#ffffff', 0.14)
      : base.accentSoft;

  let headerBg = base.headerBg;
  let headerInk = base.headerInk;
  if (hasCustom && customColor) {
    if (spec.headerStyle === 'solid-band') {
      headerBg = customColor;
      headerInk = bestInk(customColor);
    } else if (PHOTO_BAND_STYLES.has(spec.headerStyle)) {
      // Undefined keeps the usual pair of inks, which reads on every clearly light or dark colour.
      const isMidTone = !isLightHex(customColor) && contrastRatio('#ffffff', customColor) < 4.5;
      headerInk = isMidTone ? bestInk(customColor) : undefined;
    } else if (spec.headerStyle === 'tinted-band') {
      headerBg = mixHex(customColor, '#ffffff', 0.14);
      headerInk = readableShade(mixHex(customColor, '#09090b', 0.7), headerBg, 3);
    }
  }

  let sidebarBg = base.sidebarBg;
  let sidebarInk = base.sidebarInk;
  let sidebarSubInk = base.sidebarSubInk;
  if (hasCustom && customColor && spec.columns === 2) {
    if (spec.sidebarStyle === 'solid-primary') {
      sidebarBg = customColor;
      sidebarInk = readableInk(customColor, isLightHex(customColor) ? '#09090b' : '#ffffff');
      sidebarSubInk = isLightHex(customColor)
        ? '#3f3f46'
        : mixHex(customColor, '#ffffff', 0.25);
    } else if (spec.sidebarStyle === 'tinted') {
      sidebarBg = mixHex(customColor, '#ffffff', 0.12);
      sidebarInk = readableShade(mixHex(customColor, '#09090b', 0.5), sidebarBg, 4.5);
      sidebarSubInk = customColor;
    } else if (spec.sidebarStyle === 'solid-dark') {
      sidebarSubInk = customColor;
    }
  }

  // Titles, dates and details of the side column are small text in this colour.
  // Its lines and the ring of the photo keep the colour as it was picked.
  let sidebarRule = sidebarSubInk;
  if (sidebarSubInk && sidebarBg) {
    sidebarRule = readableSidebarInk(spec.id, sidebarSubInk, sidebarBg);
    sidebarSubInk = hasCustom ? readableShade(sidebarSubInk, sidebarBg, 4.5) : sidebarRule;
  }

  // A picked colour that is too pale or too dark for the text drawn in it gives way to its nearest
  // readable shade there: 3:1 for the name and section titles, 4.5:1 for small text. Each ink is
  // measured on the surface it is drawn on; only the band styles put the name on `headerBg`.
  // Without a pick the template's own colours are kept exactly.
  const nameInk =
    spec.headerStyle === 'solid-band'
      ? headerInk || '#ffffff'
      : hasCustom && customColor
        ? readableShade(customColor, spec.headerStyle === 'tinted-band' && headerBg ? headerBg : base.pageBg, 3)
        : base.nameInk;
  const secTitleInk = hasCustom ? readableShade(accent, base.pageBg, 3) : (base.headingInk ?? accent);
  const sidebarPaper = sidebarBg || base.pageBg;
  const sidebarTitleInk = hasCustom
    ? readableShade(accent, sidebarPaper, 3)
    : readableSidebarInk(spec.id, secTitleInk, sidebarPaper);

  return {
    hasOwnAccent: hasCustom,
    pageBg: base.pageBg,
    bodyInk: base.bodyInk,
    subInk: base.subInk,
    contactInk: base.contactInk,
    chromeInk: base.chromeInk,
    chromeRule: base.chromeRule,
    nameInk,
    hdrRule: accent,
    accentInk: hasCustom ? readableShade(accent, base.pageBg, 4.5) : accent,
    secTitleInk,
    accentFill: hasCustom ? accent : secTitleInk,
    secRule: hasCustom && customColor ? (spec.isDarkPaper ? customColor : mixHex(customColor, '#ffffff', 0.38)) : base.rule,
    accentSoft,
    headerBg,
    headerInk,
    sidebarBg,
    sidebarInk,
    sidebarSubInk,
    sidebarRule,
    sidebarTitleInk,
    pillBg: accentSoft,
    pillInk: spec.isDarkPaper ? base.bodyInk : mixHex(accent, '#09090b', 0.8),
  };
}

export function isDarkPaperTemplate(tpl: string): boolean {
  return getTemplateSpec(tpl).isDarkPaper;
}

export function defaultFontCategoryForTemplate(tpl: string): PdfFontCategory {
  return getTemplateSpec(tpl).defaultFont;
}
