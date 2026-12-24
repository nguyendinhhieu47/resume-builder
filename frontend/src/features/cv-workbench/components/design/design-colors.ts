/** Accent colours offered for the CV sheet, with the message key of each name. */
export const ACCENT_COLORS = [
  { hex: '#111827', name: 'black' },
  { hex: '#1e293b', name: 'slate' },
  { hex: '#0ea5e9', name: 'sky' },
  { hex: '#059669', name: 'green' },
  { hex: '#4f46e5', name: 'indigo' },
  { hex: '#4c1d95', name: 'violet' },
  { hex: '#9a3412', name: 'rust' },
  { hex: '#be123c', name: 'rose' },
] as const;

/** What the colour input shows when neither the CV nor the template gives a six-digit colour. */
export const FALLBACK_ACCENT = '#1e293b';
