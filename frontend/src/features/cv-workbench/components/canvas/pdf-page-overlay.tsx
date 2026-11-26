'use client';

/**
 * @file pdf-page-overlay.tsx
 * @description Interactive pointer and highlight layer aligned over each rendered PDF page.
 * Converts Forme point coordinates into responsive percentage boxes so hovering outlines a block,
 * clicking opens that section/entry in the left editor panel, and the open block is focused.
 */

import React from 'react';
import type { CvDetail } from '@/contracts/cv.contract';
import type { PageMap, PageMapNode } from '@/lib/pdf-engine/page-map';
import {
  getEntrySummaries,
  isSameSelection,
  type EditorSelection,
  type ListSectionId,
} from '../../lib/editor-selection';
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
  showTag?: boolean;
  darkPaper?: boolean;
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
  showTag = true,
  darkPaper = false,
}: PdfPageOverlayProps) {
  const page = pageMap?.pages[pageIndex];
  if (!pageMap || !page || page.width <= 0 || page.height <= 0) {
    return null;
  }

  const pageNodes = pageMap.nodes.filter((node) => node.page === pageIndex);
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

  const boxOf = (node: PageMapNode): React.CSSProperties => ({
    left: `calc(${(node.x / page.width) * 100}% - 5px)`,
    top: `calc(${(node.y / page.height) * 100}% - 3px)`,
    width: `calc(${(node.width / page.width) * 100}% + 10px)`,
    height: `calc(${(node.height / page.height) * 100}% + 6px)`,
  });

  const primaryFocusedNode = selectedBlocks[0] ?? openSectionNodes[0] ?? null;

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

      {showTag && primaryFocusedNode ? (
        <div className={styles.tagAnchor} style={boxOf(primaryFocusedNode)}>
          <span
            className={`${styles.focusTag} ${
              primaryFocusedNode.y / page.height < 0.035 ? styles.focusTagBottom : ''
            }`}
          >
            {formatFocusTagLabel(primaryFocusedNode, cv, sectionLabels)}
          </span>
        </div>
      ) : null}
    </div>
  );
}
