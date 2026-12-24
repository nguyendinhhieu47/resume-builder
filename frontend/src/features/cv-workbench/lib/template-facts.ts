/**
 * What a template is good for and what is special about its layout, as message keys
 * (`editorial.templates.roles.*` and `.features.*`). The layout facts are read from the
 * specification that draws the PDF, so they cannot promise what the PDF does not do. Photo
 * templates have their own translated text in `common.photoTemplates`.
 */

import type { TemplateStyleSpec } from '@/lib/pdf-engine/template-specs';

export const TEMPLATE_ROLE_KEYS = [
  'anyField',
  'finance',
  'consulting',
  'law',
  'operations',
  'software',
  'systems',
  'data',
  'product',
  'design',
  'writing',
  'marketing',
  'hr',
  'management',
  'healthcare',
  'education',
  'research',
  'manufacturing',
  'startup',
  'graduate',
] as const;

export type TemplateRoleKey = (typeof TEMPLATE_ROLE_KEYS)[number];

export const TEMPLATE_ROLES: Record<string, readonly TemplateRoleKey[]> = {
  'harvard-ats-clean': ['anyField'],
  'tech-minimal': ['software', 'product'],
  'terminal-noir': ['systems', 'software'],
  'executive-serif': ['management'],
  'compact-dense': ['software', 'consulting', 'research'],
  'modern-split': ['design', 'product', 'startup'],
  'corporate-clean': ['finance', 'consulting', 'operations'],
  'editorial-kicker': ['writing', 'design'],
  azurill: ['software', 'product', 'design'],
  bronzor: ['consulting', 'finance', 'law'],
  chikorita: ['marketing', 'hr', 'design'],
  ditgar: ['software', 'data', 'product'],
  ditto: ['operations', 'management'],
  gengar: ['operations', 'finance', 'product'],
  glalie: ['law', 'finance', 'management'],
  kakuna: ['graduate', 'software'],
  lapras: ['software', 'management', 'consulting'],
  leafish: ['healthcare', 'education'],
  meowth: ['software', 'finance'],
  onyx: ['software', 'product', 'hr'],
  persian: ['finance', 'consulting', 'law'],
  pikachu: ['startup', 'marketing', 'product'],
  porygon: ['operations', 'manufacturing'],
  rhyhorn: ['design', 'writing', 'software'],
  scizor: ['management', 'consulting', 'startup'],
  smeargle: ['writing', 'design'],
  'swiss-grid': ['design'],
  'monolith-dark': ['design', 'management'],
  'ribbon-creative': ['design', 'marketing', 'software'],
  'timeline-atlas': ['product', 'startup', 'software'],
  'brutalist-mono': ['software', 'design'],
  'nordic-pastel': ['design', 'marketing'],
};

export const TEMPLATE_FEATURE_KEYS = [
  'centredHeader',
  'leftHeader',
  'accentStripe',
  'colourHeader',
  'splitHeader',
  'boxedHeader',
  'titleAboveName',
  'boldName',
  'colourSidebar',
  'labelledRows',
  'timeline',
  'framedSections',
  'ruledCells',
  'numberedHeadings',
  'highlightedSummary',
  'skillChips',
  'skillBars',
  'skillDots',
  'skillGrid',
  'darkPage',
  'compact',
  'airy',
  'serif',
  'sans',
  'mono',
] as const;

export type TemplateFeatureKey = (typeof TEMPLATE_FEATURE_KEYS)[number];

const HEADER_FEATURES: Partial<Record<TemplateStyleSpec['headerStyle'], TemplateFeatureKey>> = {
  'classic-centered': 'centredHeader',
  'classic-left': 'leftHeader',
  'accent-left-bar': 'accentStripe',
  'solid-band': 'colourHeader',
  'tinted-band': 'colourHeader',
  'split-row': 'splitHeader',
  'boxed-grid': 'boxedHeader',
  'editorial-kicker': 'titleAboveName',
  'swiss-bold': 'boldName',
};

const DECORATION_FEATURES: Partial<Record<TemplateStyleSpec['sectionDecoration'], TemplateFeatureKey>> = {
  timeline: 'timeline',
  card: 'framedSections',
  'grid-cells': 'ruledCells',
};

const SKILL_FEATURES: Partial<Record<TemplateStyleSpec['skillStyle'], TemplateFeatureKey>> = {
  pills: 'skillChips',
  bars: 'skillBars',
  dots: 'skillDots',
  'compact-grid': 'skillGrid',
};

/** The layout facts of a template that is not a photo template, the most visible ones first. */
export function templateFeatures(spec: TemplateStyleSpec): TemplateFeatureKey[] {
  const features: Array<TemplateFeatureKey | false | undefined> = [
    HEADER_FEATURES[spec.headerStyle],
    (['tinted', 'solid-primary', 'solid-dark'] as string[]).includes(spec.sidebarStyle) && 'colourSidebar',
    spec.layoutMode === 'labeled-rows' && 'labelledRows',
    DECORATION_FEATURES[spec.sectionDecoration],
    spec.headingStyle === 'numbered' && 'numberedHeadings',
    spec.summaryStyle !== 'normal' && 'highlightedSummary',
    SKILL_FEATURES[spec.skillStyle],
    spec.isDarkPaper && 'darkPage',
    spec.defaultMarginMm <= 13 && 'compact',
    spec.defaultMarginMm >= 18 && 'airy',
    spec.defaultFont,
  ];
  return features.filter((feature) => feature !== undefined && feature !== false);
}
