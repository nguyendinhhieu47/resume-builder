'use client';

/**
 * @file pdf-page-overlay.tsx
 * @description Interactive layer over each drawn PDF page. Forme's point coordinates become
 * percentage boxes, so hovering outlines a block, clicking opens that section or entry in the
 * editor panel, and the open block carries its action bar.
 */

import type { CSSProperties, ReactNode } from 'react';

import type { PageMap, PageMapFieldNode, PageMapNode } from '@/lib/pdf-engine/page-map';
import { cx } from '@/lib/cx';

import { isSameSelection, type EditorSelection, type ListSectionId } from '../../lib/editor-selection';
import { barMaxWidth, barPlacement, isBarCompact } from './canvas-geometry';
import inkStyles from './canvas-ink.module.css';
import { PdfBlockActionBar, type PdfBlockActionBarProps } from './pdf-block-action-bar';
import styles from './pdf-page-overlay.module.css';

const LIST_SECTION_IDS = new Set<string>([
  'profiles',
  'experience',
  'education',
  'skills',
  'projects',
  'languages',
  'awards',
  'certifications',
  'interests',
  'volunteer',
  'references',
] satisfies ListSectionId[]);

export interface PdfPageOverlayProps {
  pageIndex: number;
  /** The page's drawn size, in pixels. */
  width: number;
  height: number;
  /** Width of the visible canvas, which can be less than the page. */
  viewportWidth: number;
  /** The buttons are large enough for a finger. */
  isCoarse: boolean;
  pageMap: PageMap | null;
  selection: EditorSelection | null;
  onSelect: (selection: EditorSelection) => void;
  blockHint: string;
  fieldHint: string;
  darkPaper: boolean;
  /** Fields can be opened on the page, and the selected block has its actions. */
  isEditable: boolean;
  activeFieldKey: string | null;
  onActivateField: (field: PageMapFieldNode) => void;
  /** Null when the page is only looked at. */
  bar: Omit<PdfBlockActionBarProps, 'node' | 'maxWidth' | 'isCompact'> | null;
}

function toEditorSelection(node: PageMapNode): EditorSelection | null {
  if (node.kind === 'header') return { kind: 'header' };
  if (!LIST_SECTION_IDS.has(node.sectionId)) return null;
  const sectionId = node.sectionId as ListSectionId;
  return node.kind === 'section' ? { kind: 'section', sectionId } : { kind: 'item', sectionId, itemId: node.itemId };
}

export function PdfPageOverlay({
  pageIndex,
  width,
  height,
  viewportWidth,
  isCoarse,
  pageMap,
  selection,
  onSelect,
  blockHint,
  fieldHint,
  darkPaper,
  isEditable,
  activeFieldKey,
  onActivateField,
  bar,
}: PdfPageOverlayProps): ReactNode {
  const page = pageMap?.pages[pageIndex];
  if (!pageMap || !page || page.width <= 0 || page.height <= 0) return null;

  const nodes = pageMap.nodes.filter((node) => node.page === pageIndex);
  const fields = isEditable ? pageMap.fields.filter((field) => field.page === pageIndex) : [];
  const sectionsWithItems = new Set(nodes.flatMap((node) => (node.kind === 'item' ? [node.sectionId] : [])));

  // Sections containing entries are clicked through their items; `profiles` lives inside the header
  // so clicking the header always opens Basics, while opening Profiles highlights the contact line.
  const blocks = nodes.filter(
    (node) => node.kind !== 'section' || (!sectionsWithItems.has(node.sectionId) && node.sectionId !== 'profiles')
  );
  const selectedBlocks = blocks.filter((node) => isSameSelection(selection, toEditorSelection(node)));

  // The open section whose entries are the blocks, or the contact line for a profile.
  const openSectionId =
    selection?.kind === 'section' && selectedBlocks.length === 0
      ? selection.sectionId
      : selection?.kind === 'item' && selection.sectionId === 'profiles'
        ? 'profiles'
        : null;
  const openSections = nodes.filter((node) => node.kind === 'section' && node.sectionId === openSectionId);
  const focusedNode = selectedBlocks[0] ?? openSections[0];

  const place = focusedNode && barPlacement(focusedNode, page, height, isCoarse);

  const boxOf = (
    box: { x: number; y: number; width: number; height: number },
    padX: number,
    padY: number
  ): CSSProperties => ({
    left: `calc(${(box.x / page.width) * 100}% - ${padX}px)`,
    top: `calc(${(box.y / page.height) * 100}% - ${padY}px)`,
    width: `calc(${(box.width / page.width) * 100}% + ${2 * padX}px)`,
    height: `calc(${(box.height / page.height) * 100}% + ${2 * padY}px)`,
  });

  /** The block's height, over the whole width of the page. */
  const rowOf = (box: { y: number; height: number }): CSSProperties => ({
    top: `calc(${(box.y / page.height) * 100}% - 3px)`,
    height: `calc(${(box.height / page.height) * 100}% + 6px)`,
  });

  return (
    <div className={cx(styles.overlayRoot, inkStyles.ink, darkPaper && inkStyles.onDark)}>
      {/* For the pointer only: the editor panel has all of it for the keyboard and screen readers. */}
      <div aria-hidden="true">
        {blocks.map((node) => {
          const target = toEditorSelection(node);
          if (!target) return null;
          const isSelected = selectedBlocks.includes(node);
          return (
            <div
              key={`${node.key}:${node.y}`}
              className={cx(styles.blockHit, isSelected && styles.blockSelected)}
              style={boxOf(node, 5, 3)}
              title={blockHint}
              data-active-focus={isSelected ? 'true' : undefined}
              onClick={() => onSelect(target)}
            />
          );
        })}

        {openSections.map((node) => (
          <div
            key={`open:${node.key}:${node.y}`}
            className={styles.sectionBox}
            style={boxOf(node, 5, 3)}
            data-active-focus="true"
          />
        ))}

        {fields.map((field) => (
          <div
            key={`${field.key}:${field.y}`}
            className={cx(
              styles.fieldHit,
              field.style.editorKind === 'popover' && styles.fieldHitPopover,
              activeFieldKey === field.key && styles.fieldHitActive
            )}
            style={boxOf(field, 2, 1)}
            title={fieldHint}
            onClick={() => onActivateField(field)}
          />
        ))}
      </div>

      {bar && place ? (
        <div className={cx(styles.barAnchor, place.below && styles.below)} style={rowOf(focusedNode)}>
          <div className={cx(styles.barRow, place.atStart && styles.atStart)}>
            <PdfBlockActionBar
              {...bar}
              node={focusedNode}
              maxWidth={barMaxWidth(viewportWidth)}
              isCompact={isBarCompact(width, viewportWidth)}
            />
            <span className={styles.barInset} style={{ width: `calc(${place.inset * 100}% - 7px)` }} />
          </div>
        </div>
      ) : null}
    </div>
  );
}
