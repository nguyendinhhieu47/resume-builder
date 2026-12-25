/**
 * @file pdf-theme.ts
 * @description Palette and font resolution over `TEMPLATE_SPECS`, honoring user custom accent colors
 * and preserving dark-paper contrast for dark templates.
 */

import type { AppLocale } from '../../i18n/locales.ts';
import type { PdfFontCategory } from './forme-client';
import { getTemplateSpec, isLightHex, mixHex } from './template-specs.ts';
import { bestInk, channelDistance, contrastRatio, ensureContrast } from './template-colors.ts';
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
}

export interface PdfPalette {
  pageBg: string;
  bodyInk: string;
  subInk: string;
  contactInk: string;
  chromeInk: string;
  chromeRule: string;
  nameInk: string;
  hdrRule: string;
  secTitleInk: string;
  secRule: string;
  accentSoft: string;
  headerBg?: string;
  headerInk?: string;
  sidebarBg?: string;
  sidebarInk?: string;
  sidebarSubInk?: string;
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
      headerInk = mixHex(customColor, '#09090b', 0.7);
    } else if (spec.headerStyle === 'boxed-grid') {
      headerBg = customColor;
      headerInk = isLightHex(customColor) ? '#09090b' : '#ffffff';
    }
  }

  let sidebarBg = base.sidebarBg;
  let sidebarInk = base.sidebarInk;
  let sidebarSubInk = base.sidebarSubInk;
  if (hasCustom && customColor && spec.columns === 2) {
    if (spec.sidebarStyle === 'solid-primary') {
      sidebarBg = customColor;
      sidebarInk = isLightHex(customColor) ? '#09090b' : '#ffffff';
      sidebarSubInk = isLightHex(customColor)
        ? '#3f3f46'
        : mixHex(customColor, '#ffffff', 0.25);
    } else if (spec.sidebarStyle === 'tinted') {
      sidebarBg = mixHex(customColor, '#ffffff', 0.12);
      sidebarInk = mixHex(customColor, '#09090b', 0.5);
      sidebarSubInk = customColor;
    } else if (spec.sidebarStyle === 'solid-dark') {
      sidebarSubInk = customColor;
    }
  }

  // Photo templates put titles, icons and dates in this colour on the sidebar, so a
  // picked colour must stay readable there (older templates keep their exact output).
  if (sidebarSubInk && sidebarBg) sidebarSubInk = readableSidebarInk(spec.id, sidebarSubInk, sidebarBg);

  // A picked colour is used as text for the name and section titles; a near-white or
  // near-black pick would vanish against the page, so it is pushed to 3:1 there.
  // Without a pick the template's own colours are kept exactly.
  const nameInk =
    spec.headerStyle === 'solid-band'
      ? headerInk || '#ffffff'
      : hasCustom && customColor
        ? ensureContrast(customColor, headerBg || base.pageBg)
        : base.nameInk;
  const secTitleInk = hasCustom ? ensureContrast(accent, base.pageBg) : (base.headingInk ?? accent);

  return {
    pageBg: base.pageBg,
    bodyInk: base.bodyInk,
    subInk: base.subInk,
    contactInk: base.contactInk,
    chromeInk: base.chromeInk,
    chromeRule: base.chromeRule,
    nameInk,
    hdrRule: accent,
    secTitleInk,
    secRule: hasCustom && customColor ? (spec.isDarkPaper ? customColor : mixHex(customColor, '#ffffff', 0.38)) : base.rule,
    accentSoft,
    headerBg,
    headerInk,
    sidebarBg,
    sidebarInk,
    sidebarSubInk,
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
