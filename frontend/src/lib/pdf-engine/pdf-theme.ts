import type { PdfFontCategory } from './forme-client';

export interface ResumePdfLabels {
  templateName?: string;
  summary?: string;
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
}

export function resolvePdfPalette(tpl: string, customColor?: string): PdfPalette {
  const isNoir = tpl === 'terminal-noir';
  const hasCustom = Boolean(customColor && /^#[0-9a-fA-F]{6}$/.test(customColor));

  const pageBg = isNoir ? '#0a0f18' : '#ffffff';
  const bodyInk = isNoir ? '#10b981' : '#111827';
  const subInk = isNoir ? '#34d399' : '#4b5563';
  const contactInk = isNoir ? '#6ee7b7' : '#374151';
  const chromeInk = isNoir ? '#34d399' : '#6b7280';
  const chromeRule = isNoir ? '#059669' : '#e5e7eb';

  if (hasCustom && customColor) {
    return {
      pageBg,
      bodyInk,
      subInk,
      contactInk,
      chromeInk,
      chromeRule,
      nameInk: customColor,
      hdrRule: customColor,
      secTitleInk: customColor,
      secRule: customColor,
    };
  }

  switch (tpl) {
    case 'tech-minimal':
      return {
        pageBg, bodyInk, subInk, contactInk, chromeInk, chromeRule,
        nameInk: '#0f172a',
        hdrRule: '#0284c7',
        secTitleInk: '#0369a1',
        secRule: '#bae6fd',
      };
    case 'terminal-noir':
      return {
        pageBg, bodyInk, subInk, contactInk, chromeInk, chromeRule,
        nameInk: '#10b981',
        hdrRule: '#10b981',
        secTitleInk: '#10b981',
        secRule: '#059669',
      };
    case 'executive-serif':
      return {
        pageBg, bodyInk, subInk, contactInk, chromeInk, chromeRule,
        nameInk: '#3b0764',
        hdrRule: '#4c1d95',
        secTitleInk: '#4c1d95',
        secRule: '#d8b4fe',
      };
    case 'compact-dense':
      return {
        pageBg, bodyInk, subInk, contactInk, chromeInk, chromeRule,
        nameInk: '#111827',
        hdrRule: '#111827',
        secTitleInk: '#9a3412',
        secRule: '#fdba74',
      };
    case 'modern-split':
      return {
        pageBg, bodyInk, subInk, contactInk, chromeInk, chromeRule,
        nameInk: '#1e1b4b',
        hdrRule: '#4f46e5',
        secTitleInk: '#4338ca',
        secRule: '#c7d2fe',
      };
    case 'corporate-clean':
      return {
        pageBg, bodyInk, subInk, contactInk, chromeInk, chromeRule,
        nameInk: '#064e3b',
        hdrRule: '#059669',
        secTitleInk: '#047857',
        secRule: '#a7f3d0',
      };
    case 'editorial-kicker':
      return {
        pageBg, bodyInk, subInk, contactInk, chromeInk, chromeRule,
        nameInk: '#111827',
        hdrRule: '#d97706',
        secTitleInk: '#b45309',
        secRule: '#fde68a',
      };
    default:
      return {
        pageBg, bodyInk, subInk, contactInk, chromeInk, chromeRule,
        nameInk: '#111827',
        hdrRule: '#111827',
        secTitleInk: '#111827',
        secRule: '#111827',
      };
  }
}

export function defaultFontCategoryForTemplate(tpl: string): PdfFontCategory {
  if (tpl === 'terminal-noir') return 'mono';
  if (tpl === 'harvard-ats-clean' || tpl === 'executive-serif' || tpl === 'editorial-kicker') {
    return 'serif';
  }
  return 'sans';
}
