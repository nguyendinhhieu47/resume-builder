'use client';

import { useCallback, useMemo, useRef, useState } from 'react';

import type { CvDetail } from '@/contracts/cv.contract';
import {
  parseResumeFieldKey,
  pdfFieldKeys,
  type PageMap,
  type PageMapFieldNode,
  type PageMapNode,
} from '@/lib/pdf-engine/page-map';
import type { ActivePdfHighlight } from '@/lib/pdf-engine/resume-pdf-document';

import type { UseCvBuilderReturn } from '../../hooks/use-cv-builder';
import type { EditorSelection, ListSectionId } from '../../lib/editor-selection';
import {
  fieldTargetToSelection,
  isHighlightSection,
  readInlineFieldValue,
  type HighlightSectionId,
} from '../../lib/inline-field-binding';
import { currentBulletIndex, fieldNodeFor, isFieldInCv, type BulletChange } from './canvas-fields';

export interface OpenDetails {
  sectionId: ListSectionId;
  itemId: string;
  anchorNode: PageMapNode;
}

interface InlineEditingOptions {
  builder: Partial<UseCvBuilderReturn>;
  cv: CvDetail;
  /** Of the page on screen. */
  pageMap: PageMap | null;
  isEnabled: boolean;
}

/**
 * Which field is open on the page, or which entry's details. Every keystroke is already in the CV,
 * so closing never loses text: on blur, on Escape, or because another block was pressed.
 */
export function useInlineEditing({ builder, cv, pageMap, isEnabled }: InlineEditingOptions) {
  const { setSelection, insertEntryHighlight, removeEntryHighlight } = builder;
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [openDetails, setOpenDetails] = useState<OpenDetails | null>(null);
  const [lastDrawn, setLastDrawn] = useState<PageMapFieldNode | null>(null);
  /** A bullet added here; it goes away again if it is left empty. */
  const [addedKey, setAddedKey] = useState<string | null>(null);
  /** Bullets added and removed since `map` was drawn. */
  const changes = useRef<{ map: PageMap | null; list: BulletChange[] }>({ map: null, list: [] });

  const fieldKey = isEnabled ? openKey : null;
  const target = useMemo(() => (fieldKey ? parseResumeFieldKey(fieldKey) : undefined), [fieldKey]);

  const drawn = fieldKey ? pageMap?.fields.find((field) => field.key === fieldKey) : undefined;
  if (drawn && drawn !== lastDrawn) setLastDrawn(drawn);
  const field =
    pageMap && target && isFieldInCv(cv, target) ? fieldNodeFor(fieldKey, pageMap, lastDrawn) : undefined;

  const activeHighlight = useMemo<ActivePdfHighlight | null>(
    () =>
      target?.kind === 'itemHighlight'
        ? { sectionId: target.sectionId, itemId: target.itemId, index: target.index }
        : null,
    [target]
  );

  const noteChange = useCallback(
    (change: BulletChange) => {
      if (changes.current.map !== pageMap) changes.current = { map: pageMap, list: [] };
      changes.current.list.push(change);
    },
    [pageMap]
  );

  const emptyAdded = useMemo(
    () =>
      addedKey !== null &&
      addedKey === fieldKey &&
      target?.kind === 'itemHighlight' &&
      !readInlineFieldValue(cv, target).trim()
        ? target
        : null,
    [addedKey, fieldKey, target, cv]
  );

  const close = useCallback(() => {
    setOpenKey(null);
    setOpenDetails(null);
    setAddedKey(null);
    if (!emptyAdded || !isHighlightSection(emptyAdded.sectionId)) return;
    const { sectionId, itemId, index } = emptyAdded;
    removeEntryHighlight?.(emptyAdded.sectionId, itemId, index);
    noteChange({ sectionId, itemId, index, change: 'removed' });
  }, [emptyAdded, removeEntryHighlight, noteChange]);

  const selectBlock = useCallback(
    (selection: EditorSelection) => {
      close();
      setSelection?.(selection);
    },
    [close, setSelection]
  );

  const openField = useCallback(
    (node: PageMapFieldNode) => {
      close();
      let key: string | null = node.key;
      if (node.kind === 'itemHighlight') {
        const list = changes.current.map === pageMap ? changes.current.list : [];
        const index = currentBulletIndex(node, list);
        key = index === null ? null : pdfFieldKeys.itemHighlight(node.sectionId, node.itemId, index);
      }
      setOpenKey(key);
      const selection = fieldTargetToSelection(node);
      if (selection) setSelection?.(selection);
    },
    [close, pageMap, setSelection]
  );

  /** Adds a bullet after `afterIndex`, or at the end, and opens it. */
  const addBullet = useCallback(
    (sectionId: HighlightSectionId, itemId: string, afterIndex?: number) => {
      if (!insertEntryHighlight) return;
      if (afterIndex === undefined) {
        // An empty one is already open there.
        if (emptyAdded?.sectionId === sectionId && emptyAdded.itemId === itemId) return;
        close();
      }
      const index = insertEntryHighlight(sectionId, itemId, afterIndex);
      noteChange({ sectionId, itemId, index, change: 'added' });
      const key = pdfFieldKeys.itemHighlight(sectionId, itemId, index);
      setAddedKey(key);
      setOpenKey(key);
    },
    [insertEntryHighlight, emptyAdded, close, noteChange]
  );

  /** Removes the empty bullet and goes on in the one before it. */
  const removeBullet = useCallback(
    (sectionId: HighlightSectionId, itemId: string, index: number) => {
      setAddedKey(null);
      removeEntryHighlight?.(sectionId, itemId, index);
      noteChange({ sectionId, itemId, index, change: 'removed' });
      setOpenKey(index > 0 ? pdfFieldKeys.itemHighlight(sectionId, itemId, index - 1) : null);
    },
    [removeEntryHighlight, noteChange]
  );

  const showDetails = useCallback(
    (sectionId: ListSectionId, itemId: string, anchorNode: PageMapNode) => {
      close();
      setOpenDetails({ sectionId, itemId, anchorNode });
    },
    [close]
  );

  return {
    fieldKey,
    field,
    details: isEnabled ? openDetails : null,
    activeHighlight,
    close,
    selectBlock,
    openField,
    addBullet,
    removeBullet,
    showDetails,
  };
}
