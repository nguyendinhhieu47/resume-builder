/**
 * @file canvas-sections.ts
 * @description Order of the sections and entries that are on the page, and whether the selected one
 * can still move.
 */

import type { CvDetail, ResumeSectionOrderKey } from '@/contracts/cv.contract';
import type { PageMap } from '@/lib/pdf-engine/page-map';
import { templateSidebarKeys } from '@/lib/pdf-engine/photo-layout';
import { getTemplateSpec } from '@/lib/pdf-engine/template-specs';
import { resolveEffectiveSectionOrder } from '@/lib/resume-presets';

import { skillEntryId, type EditorSelection, type ListSectionId } from '../../lib/editor-selection';

/** The sections drawn in the same column as `sectionKey`, in their order. */
export function sameColumnSections(
  cv: CvDetail,
  pageMap: PageMap | null,
  sectionKey: ResumeSectionOrderKey
): ResumeSectionOrderKey[] {
  if (!pageMap) return [];
  const spec = getTemplateSpec(cv.templateId || 'harvard-ats-clean');
  const isTwoCol = spec.columns === 2;
  const sidebarKeys = templateSidebarKeys(spec);
  const isInSidebar = sidebarKeys.has(sectionKey);
  return resolveEffectiveSectionOrder(cv.designConfig).filter((key) => {
    if (isTwoCol && sidebarKeys.has(key) !== isInSidebar) return false;
    if (key === 'summary') {
      return (
        pageMap.nodes.some((node) => node.key === 'header-summary') ||
        pageMap.fields.some((field) => field.kind === 'sectionTitle' && field.sectionKey === 'summary')
      );
    }
    return pageMap.nodes.some((node) => node.kind === 'section' && node.sectionId === key);
  });
}

function drawnEntryIds(cv: CvDetail, pageMap: PageMap, sectionId: ListSectionId): string[] {
  const drawn = new Set(
    pageMap.nodes.flatMap((node) => (node.kind === 'item' && node.sectionId === sectionId ? [node.itemId] : []))
  );
  const entries = (cv.content[sectionId] as Array<{ id?: string }> | undefined) ?? [];
  return entries
    .map((entry, index) => (sectionId === 'skills' ? skillEntryId(entry, index) : entry.id || String(index)))
    .filter((id) => drawn.has(id));
}

export function moveLimits(cv: CvDetail, pageMap: PageMap | null, selection: EditorSelection | null) {
  if (!pageMap || !selection || selection.kind === 'header') return { canMoveUp: true, canMoveDown: true };
  const ids: string[] =
    selection.kind === 'item'
      ? drawnEntryIds(cv, pageMap, selection.sectionId)
      : sameColumnSections(cv, pageMap, selection.sectionId as ResumeSectionOrderKey);
  const index = ids.indexOf(selection.kind === 'item' ? selection.itemId : selection.sectionId);
  return { canMoveUp: index > 0, canMoveDown: index >= 0 && index < ids.length - 1 };
}
