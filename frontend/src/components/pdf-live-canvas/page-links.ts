/**
 * @file page-links.ts
 * @description The links of a PDF page, placed over its drawn image.
 */

export interface PageLink {
  url: string;
  /** For screen readers. Missing on the later pieces of an address that takes several lines. */
  label?: string;
  left: number;
  top: number;
  width: number;
  height: number;
}

interface Viewport {
  convertToViewportRectangle: (rect: number[]) => number[];
}

const PRESSABLE = /^(https?:|mailto:|tel:)/i;

export function pageLinks(annotations: { url?: string; rect: number[] }[], viewport: Viewport): PageLink[] {
  const said = new Set<string>();
  return annotations.flatMap(({ url, rect }) => {
    if (!url || !PRESSABLE.test(url)) return [];
    const [x1, y1, x2, y2] = viewport.convertToViewportRectangle(rect);
    const label = said.has(url) ? undefined : url.replace(/^(mailto|tel):/i, '');
    said.add(url);
    return [{ url, label, left: Math.min(x1, x2), top: Math.min(y1, y2), width: Math.abs(x2 - x1), height: Math.abs(y2 - y1) }];
  });
}
