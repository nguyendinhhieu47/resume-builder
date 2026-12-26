/**
 * Templates that are no longer offered, neither in the gallery nor to the AI. A CV that has one
 * keeps it: `template-specs.ts` still draws it, and it is still called by its name. Those with a
 * photo have theirs in `common.photoTemplates`.
 */
export const RETIRED_TEMPLATE_NAMES: Readonly<Record<string, string>> = {
  'terminal-noir': 'Terminal Noir Developer',
  'monolith-dark': 'Monolith Obsidian',
  'brutalist-mono': 'Brutalist Mono',
  pikachu: 'Pikachu',
  leafish: 'Leafish',
  gengar: 'Gengar',
  chikorita: 'Chikorita',
  ditgar: 'Ditgar',
  porygon: 'Porygon',
  'ribbon-creative': 'Ribbon Charcoal',
  'nordic-pastel': 'Nordic Alabaster',
  'swiss-grid': 'Swiss Grid 01',
};
