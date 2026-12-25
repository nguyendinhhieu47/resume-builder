'use client';

import dynamic from 'next/dynamic';
import { useTranslations } from 'next-intl';

import type { PdfCanvasPageMetric } from '@/components/pdf-live-canvas';
import type { CvDetail } from '@/contracts/cv.contract';
import type { PageMap, PageMapFieldNode } from '@/lib/pdf-engine/page-map';

import type { UseCvBuilderReturn } from '../../hooks/use-cv-builder';
import {
  applyInlineFieldValue,
  isHighlightSection,
  readInlineFieldValue,
} from '../../lib/inline-field-binding';
import { anchorRectOf, pageRectsOf } from './canvas-geometry';
import type { CompositePopoverSpec } from './pdf-composite-popover';
import { PdfInlineFieldEditor } from './pdf-inline-field-editor';
import type { useInlineEditing } from './use-inline-editing';

// The only part of the page that needs React Aria.
const PdfCompositePopover = dynamic(
  () => import('./pdf-composite-popover').then((m) => m.PdfCompositePopover),
  { ssr: false }
);

interface CanvasEditLayerProps {
  pages: ReadonlyArray<PdfCanvasPageMetric>;
  pageMap: PageMap;
  editing: ReturnType<typeof useInlineEditing>;
  builder: UseCvBuilderReturn;
  cv: CvDetail;
  sectionLabels: Record<string, string>;
  /** What is selected, as the action bar names it. */
  selectionLabel: string;
  darkPaper: boolean;
}

/** The popover of a field that is more than one line of text. */
function popoverSpecOf(field: PageMapFieldNode): CompositePopoverSpec | null {
  const { editorKind, popoverKind } = field.style;
  if (editorKind !== 'popover' || !popoverKind) return null;
  const item = field.kind === 'itemField' ? field : undefined;
  return { mode: 'field', popoverKind, sectionId: item?.sectionId, itemId: item?.itemId };
}

/** The open field of the page: an input on top of its text, or a card beside it. */
export function CanvasEditLayer({
  pages,
  pageMap,
  editing,
  builder,
  cv,
  sectionLabels,
  selectionLabel,
  darkPaper,
}: CanvasEditLayerProps) {
  const t = useTranslations('workbench.canvas');
  const { field, details, close, addBullet, removeBullet } = editing;
  const { pageRects, stackWidth, stackHeight } = pageRectsOf(pages);
  const stack = { width: stackWidth, height: stackHeight };

  if (field) {
    const pageRect = pageRects[field.page];
    const pageSizePt = pageMap.pages[field.page];
    if (!pageRect || !pageSizePt || pageSizePt.width <= 0 || pageSizePt.height <= 0) return null;

    const spec = popoverSpecOf(field);
    if (spec) {
      return (
        <PdfCompositePopover
          key={field.key}
          spec={spec}
          anchorRect={anchorRectOf(field, pageRect, pageSizePt)}
          stack={stack}
          builder={builder}
          onClose={close}
        />
      );
    }

    const bullet =
      field.kind === 'itemHighlight' && isHighlightSection(field.sectionId)
        ? { sectionId: field.sectionId, itemId: field.itemId, index: field.index }
        : null;
    return (
      <PdfInlineFieldEditor
        key={field.key}
        field={field}
        label={t('editOnPage', { name: selectionLabel })}
        pageRect={pageRect}
        pageSizePt={pageSizePt}
        value={readInlineFieldValue(cv, field, sectionLabels)}
        preserveDelimiterDraft={
          field.kind === 'itemField' && (field.field === 'inline' || field.field === 'technologies')
        }
        darkPaper={darkPaper}
        onChange={(next) => builder.applyInlinePatch(field.key, (prev) => applyInlineFieldValue(prev, field, next))}
        onClose={close}
        onBulletEnter={bullet ? () => addBullet(bullet.sectionId, bullet.itemId, bullet.index) : undefined}
        onBulletBackspaceEmpty={
          bullet ? () => removeBullet(bullet.sectionId, bullet.itemId, bullet.index) : undefined
        }
      />
    );
  }

  if (details) {
    const { sectionId, itemId, anchorNode } = details;
    const node =
      pageMap.nodes.find((n) => n.kind === 'item' && n.sectionId === sectionId && n.itemId === itemId) ?? anchorNode;
    const pageRect = pageRects[node.page];
    const pageSizePt = pageMap.pages[node.page];
    if (!pageRect || !pageSizePt || pageSizePt.width <= 0 || pageSizePt.height <= 0) return null;
    return (
      <PdfCompositePopover
        key={`details:${sectionId}:${itemId}`}
        spec={{ mode: 'item-details', sectionId, itemId }}
        anchorRect={anchorRectOf(node, pageRect, pageSizePt)}
        stack={stack}
        builder={builder}
        onClose={close}
      />
    );
  }

  return null;
}
