'use client';

/**
 * @file pdf-page-overlay.tsx
 * @description Interactive pointer and highlight layer aligned over each rendered PDF page.
 * Converts Forme point coordinates into responsive percentage boxes so hovering outlines a block,
 * clicking opens that section/entry in the left editor panel, and the open block is focused.
 */

import React from 'react';
import type { CvDetail, ResumeSectionOrderKey } from '@/contracts/cv.contract';
import type { PageMap, PageMapFieldNode, PageMapNode } from '@/lib/pdf-engine/page-map';
import {
  getEntrySummaries,
  isSameSelection,
  type EditorSelection,
  type ListSectionId,
} from '../../lib/editor-selection';
import type { HighlightSectionId } from '../../lib/inline-field-binding';
import { PdfBlockActionBar, type PdfBlockActionLabels } from './pdf-block-action-bar';
import styles from './pdf-page-overlay.module.css';

const LIST_SECTION_IDS = new Set<ListSectionId>([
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
]);

export interface PdfPageOverlayProps {
  pageIndex: number;
  pageMap: PageMap | null;
  selection: EditorSelection | null;
  onSelect: (selection: EditorSelection) => void;
  cv: CvDetail;
  sectionLabels: Record<string, string>;
  clickToEditHint?: string;
  fieldClickHint?: string;
  showTag?: boolean;
  darkPaper?: boolean;
  inlineEditEnabled?: boolean;
  activeFieldKey?: string | null;
  onActivateField?: (field: PageMapFieldNode) => void;
  actionLabels?: PdfBlockActionLabels;
  onActionAddBullet?: (sectionId: HighlightSectionId, itemId: string) => void;
  onActionOpenDetails?: (
    sectionId: ListSectionId,
    itemId: string,
    anchorNode: PageMapNode
  ) => void;
  onActionToggleHide?: (sectionId: ListSectionId, itemId: string) => void;
  onActionDeleteItem?: (sectionId: ListSectionId, itemId: string) => void;
  onActionAddSectionItem?: (sectionId: ListSectionId) => void;
  onActionMoveSection?: (sectionKey: ResumeSectionOrderKey, direction: 'up' | 'down') => void;
  onActionMoveItem?: (sectionId: ListSectionId, itemId: string, direction: 'up' | 'down') => void;
  onActionAskAi?: (node: PageMapNode) => void;
  canMoveFocusedUp?: boolean;
  canMoveFocusedDown?: boolean;
}

function toEditorSelection(node: PageMapNode): EditorSelection | null {
  if (node.kind === 'header') {
    return { kind: 'header' };
  }
  if (!LIST_SECTION_IDS.has(node.sectionId as ListSectionId)) {
    return null;
  }
  const sectionId = node.sectionId as ListSectionId;
  if (node.kind === 'section') {
    return { kind: 'section', sectionId };
  }
  return { kind: 'item', sectionId, itemId: node.itemId };
}

function formatFocusTagLabel(
  node: PageMapNode,
  cv: CvDetail,
  sectionLabels: Record<string, string>
): string {
  if (node.kind === 'header') {
    return sectionLabels.basics || 'Personal Details & Summary';
  }
  const sectionTitle = sectionLabels[node.sectionId] || node.sectionId;
  if (node.kind !== 'item') {
    return sectionTitle;
  }
  const entry = getEntrySummaries(cv.content, node.sectionId as ListSectionId).find(
    (item) => item.id === node.itemId
  );
  const entryTitle = entry?.title?.trim();
  return entryTitle ? `${sectionTitle} · ${entryTitle}` : sectionTitle;
}

export function PdfPageOverlay({
  pageIndex,
  pageMap,
  selection,
  onSelect,
  cv,
  sectionLabels,
  clickToEditHint,
  fieldClickHint,
  showTag = true,
  darkPaper = false,
  inlineEditEnabled = false,
  activeFieldKey = null,
  onActivateField,
  actionLabels,
  onActionAddBullet,
  onActionOpenDetails,
  onActionToggleHide,
  onActionDeleteItem,
  onActionAddSectionItem,
  onActionMoveSection,
  onActionMoveItem,
  onActionAskAi,
  canMoveFocusedUp = true,
  canMoveFocusedDown = true,
}: PdfPageOverlayProps) {
  const page = pageMap?.pages[pageIndex];
  if (!pageMap || !page || page.width <= 0 || page.height <= 0) {
    return null;
  }

  const pageNodes = pageMap.nodes.filter((node) => node.page === pageIndex);
  const pageFields = inlineEditEnabled
    ? (pageMap.fields ?? []).filter((field) => field.page === pageIndex)
    : [];
  const sectionsWithItems = new Set(
    pageNodes.flatMap((node) => (node.kind === 'item' ? [node.sectionId] : []))
  );

  // Sections containing entries are clicked through their items; `profiles` lives inside the header
  // so clicking the header always opens Basics, while opening Profiles highlights the contact line.
  const clickableBlocks = pageNodes.filter(
    (node) =>
      node.kind !== 'section' ||
      (!sectionsWithItems.has(node.sectionId) && node.sectionId !== 'profiles')
  );

  const selectedBlocks = clickableBlocks.filter((node) =>
    isSameSelection(selection, toEditorSelection(node))
  );

  const openSectionNodes =
    selection?.kind === 'section' && selectedBlocks.length === 0
      ? pageNodes.filter(
          (node) => node.kind === 'section' && node.sectionId === selection.sectionId
        )
      : selection?.kind === 'item' && selection.sectionId === 'profiles'
        ? pageNodes.filter((node) => node.kind === 'section' && node.sectionId === 'profiles')
        : [];

  const boxOf = (node: { x: number; y: number; width: number; height: number }): React.CSSProperties => ({
    left: `calc(${(node.x / page.width) * 100}% - 5px)`,
    top: `calc(${(node.y / page.height) * 100}% - 3px)`,
    width: `calc(${(node.width / page.width) * 100}% + 10px)`,
    height: `calc(${(node.height / page.height) * 100}% + 6px)`,
  });

  const fieldBoxOf = (field: PageMapFieldNode): React.CSSProperties => ({
    left: `calc(${(field.x / page.width) * 100}% - 2px)`,
    top: `calc(${(field.y / page.height) * 100}% - 1px)`,
    width: `calc(${(field.width / page.width) * 100}% + 4px)`,
    height: `calc(${(field.height / page.height) * 100}% + 2px)`,
  });

  const primaryFocusedNode = selectedBlocks[0] ?? openSectionNodes[0] ?? null;
  const focusedItemHidden =
    primaryFocusedNode?.kind === 'item'
      ? Boolean(
          getEntrySummaries(cv.content, primaryFocusedNode.sectionId as ListSectionId).find(
            (item) => item.id === primaryFocusedNode.itemId
          )?.hidden
        )
      : false;

  return (
    <div
      className={`${styles.overlayRoot} ${darkPaper ? styles.darkPaper : ''}`}
      aria-hidden="true"
    >
      {clickableBlocks.map((node) => {
        const target = toEditorSelection(node);
        if (!target) return null;
        const isSelected = selectedBlocks.includes(node);
        return (
          <div
            key={`${node.key}:${node.y}`}
            className={`${styles.blockHit} ${isSelected ? styles.blockSelected : ''}`}
            style={boxOf(node)}
            title={clickToEditHint}
            data-active-focus={isSelected ? 'true' : undefined}
            onClick={() => onSelect(target)}
          />
        );
      })}

      {openSectionNodes.map((node) => (
        <div
          key={`open:${node.key}:${node.y}`}
          className={styles.sectionBox}
          style={boxOf(node)}
          data-active-focus="true"
        />
      ))}

      {pageFields.map((field) => {
        const isActive = activeFieldKey === field.key;
        const isPopover = field.style.editorKind === 'popover';
        return (
          <div
            key={`${field.key}:${field.y}`}
            className={`${styles.fieldHit} ${isPopover ? styles.fieldHitPopover : styles.fieldHitText} ${isActive ? styles.fieldHitActive : ''}`}
            style={fieldBoxOf(field)}
            title={fieldClickHint ?? clickToEditHint}
            onClick={(e) => {
              e.stopPropagation();
              onActivateField?.(field);
            }}
          />
        );
      })}

      {showTag && primaryFocusedNode ? (
        <div className={styles.tagAnchor} style={boxOf(primaryFocusedNode)}>
          {inlineEditEnabled && actionLabels ? (
            <PdfBlockActionBar
              node={primaryFocusedNode}
              label={formatFocusTagLabel(primaryFocusedNode, cv, sectionLabels)}
              placeBottom={primaryFocusedNode.y / page.height < 0.045}
              isHidden={focusedItemHidden}
              canMoveUp={canMoveFocusedUp}
              canMoveDown={canMoveFocusedDown}
              labels={actionLabels}
              onAddBullet={onActionAddBullet}
              onOpenDetails={onActionOpenDetails}
              onToggleHide={onActionToggleHide}
              onDeleteItem={onActionDeleteItem}
              onAddSectionItem={onActionAddSectionItem}
              onMoveSection={onActionMoveSection}
              onMoveItem={onActionMoveItem}
              onAskAi={onActionAskAi}
            />
          ) : (
            <span
              className={`${styles.focusTag} ${
                primaryFocusedNode.y / page.height < 0.035 ? styles.focusTagBottom : ''
              }`}
            >
              {formatFocusTagLabel(primaryFocusedNode, cv, sectionLabels)}
            </span>
          )}
        </div>
      ) : null}
    </div>
  );
}
