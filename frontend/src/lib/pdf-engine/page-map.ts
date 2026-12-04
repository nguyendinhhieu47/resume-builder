/**
 * @file page-map.ts
 * @description Semantic node tagging and Forme layout bounding-box extraction
 * for two-way interactive focus sync between the PDF live preview and the editor.
 */

import { Fragment, isValidElement, type ReactElement, type ReactNode } from 'react';
import type { ElementInfo, LayoutInfo } from '@formepdf/core';

export const NODE_SOURCE_PREFIX = 'ez-node:';
export const NODE_CONTENT_PREFIX = 'ez-in:';
export const NODE_FIELD_PREFIX = 'ez-field:';

export type PdfFieldEditorKind = 'inline' | 'popover';

export type PdfFieldPopoverKind =
  | 'contacts'
  | 'dates'
  | 'skill-visual'
  | 'edu-degree'
  | 'language'
  | 'ref-role'
  | 'ref-contact';

export interface PdfFieldStyleMeta {
  fontCategory: 'serif' | 'sans' | 'mono';
  fontSizePt: number;
  fontWeight?: 'normal' | 'bold';
  fontStyle?: 'normal' | 'italic';
  color: string;
  bgColor: string;
  textAlign?: 'left' | 'center' | 'right' | 'justify';
  lineHeight?: number;
  letterSpacingPt?: number;
  uppercase?: boolean;
  multiline?: boolean;
  editorKind: PdfFieldEditorKind;
  popoverKind?: PdfFieldPopoverKind;
  placeholder?: string;
}

export type PageMapTarget =
  | { kind: 'header' }
  | { kind: 'section'; sectionId: string }
  | { kind: 'item'; sectionId: string; itemId: string };

export type PageMapFieldTarget =
  | { kind: 'headerField'; field: 'fullName' | 'title' | 'contacts' | 'summary' | 'objective' }
  | { kind: 'sectionTitle'; sectionKey: string }
  | { kind: 'itemField'; sectionId: string; itemId: string; field: string }
  | { kind: 'itemHighlight'; sectionId: string; itemId: string; index: number };

export type PageMapNode = PageMapTarget & {
  key: string;
  /** 0-based page index. */
  page: number;
  /** Position and dimensions in PDF points relative to page top-left. */
  x: number;
  y: number;
  width: number;
  height: number;
};

export type PageMapFieldNode = PageMapFieldTarget & {
  key: string;
  /** 0-based page index. */
  page: number;
  /** Position and dimensions in PDF points relative to page top-left. */
  x: number;
  y: number;
  width: number;
  height: number;
  style: PdfFieldStyleMeta;
};

export interface PageMap {
  pages: { width: number; height: number }[];
  nodes: PageMapNode[];
  fields: PageMapFieldNode[];
}

export interface FormeSourceLocation {
  file: string;
  line: number;
  column: number;
}

const DEFAULT_FIELD_STYLE: PdfFieldStyleMeta = {
  fontCategory: 'sans',
  fontSizePt: 10.5,
  color: '#111827',
  bgColor: '#ffffff',
  editorKind: 'inline',
};

export const pdfNodeKeys = {
  header: (): string => 'header',
  summary: (): string => 'header-summary',
  section: (sectionId: string): string => `section/${encodeURIComponent(sectionId)}`,
  item: (sectionId: string, itemId: string): string =>
    `section/${encodeURIComponent(sectionId)}/item/${encodeURIComponent(itemId)}`,
};

export const pdfFieldKeys = {
  headerField: (field: 'fullName' | 'title' | 'contacts' | 'summary' | 'objective'): string =>
    `field/header/${encodeURIComponent(field)}`,
  sectionTitle: (sectionKey: string): string =>
    `field/sectionTitle/${encodeURIComponent(sectionKey)}`,
  itemField: (sectionId: string, itemId: string, field: string): string =>
    `field/item/${encodeURIComponent(sectionId)}/${encodeURIComponent(itemId)}/${encodeURIComponent(field)}`,
  itemHighlight: (sectionId: string, itemId: string, index: number): string =>
    `field/highlight/${encodeURIComponent(sectionId)}/${encodeURIComponent(itemId)}/${index}`,
};

function decodeSegment(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

/**
 * Parses a semantic node key back into a strongly-typed editor target.
 * Intermediate or unknown keys return `undefined`.
 */
export function parseResumeNodeKey(key: string): PageMapTarget | undefined {
  if (!key) return undefined;
  if (key === 'header' || key === 'header-summary') {
    return { kind: 'header' };
  }
  const segments = key.split('/');
  if (segments.length === 2 && segments[0] === 'section' && segments[1]) {
    return { kind: 'section', sectionId: decodeSegment(segments[1]) };
  }
  if (
    segments.length === 4 &&
    segments[0] === 'section' &&
    segments[1] &&
    segments[2] === 'item' &&
    segments[3]
  ) {
    return {
      kind: 'item',
      sectionId: decodeSegment(segments[1]),
      itemId: decodeSegment(segments[3]),
    };
  }
  return undefined;
}

/**
 * Parses a semantic field key back into a strongly-typed field target.
 */
export function parseResumeFieldKey(key: string): PageMapFieldTarget | undefined {
  if (!key) return undefined;
  const segments = key.split('/');
  if (segments[0] !== 'field') return undefined;

  if (segments.length === 3 && segments[1] === 'header' && segments[2]) {
    const field = decodeSegment(segments[2]);
    if (
      field === 'fullName' ||
      field === 'title' ||
      field === 'contacts' ||
      field === 'summary' ||
      field === 'objective'
    ) {
      return { kind: 'headerField', field };
    }
    return undefined;
  }

  if (segments.length === 3 && segments[1] === 'sectionTitle' && segments[2]) {
    return { kind: 'sectionTitle', sectionKey: decodeSegment(segments[2]) };
  }

  if (segments.length === 5 && segments[1] === 'item' && segments[2] && segments[3] && segments[4]) {
    return {
      kind: 'itemField',
      sectionId: decodeSegment(segments[2]),
      itemId: decodeSegment(segments[3]),
      field: decodeSegment(segments[4]),
    };
  }

  if (segments.length === 5 && segments[1] === 'highlight' && segments[2] && segments[3] && segments[4]) {
    const index = Number(segments[4]);
    if (!Number.isInteger(index) || index < 0) return undefined;
    return {
      kind: 'itemHighlight',
      sectionId: decodeSegment(segments[2]),
      itemId: decodeSegment(segments[3]),
      index,
    };
  }

  return undefined;
}

const nodeTagRegistry = new WeakMap<object, string>();
const fieldTagRegistry = new WeakMap<object, { key: string; style: PdfFieldStyleMeta }>();

/**
 * Associates a concrete Forme ReactElement (e.g. `<View>` or `<Text>`) with a semantic key
 * so `collectFormeSourceMap` can inject `sourceLocation` for Forme layout extraction.
 */
export function tagPdfNode<T extends ReactElement>(key: string, element: T): T {
  nodeTagRegistry.set(element, key);
  return element;
}

/**
 * Associates a concrete Forme ReactElement (typically `<Text>` or `<View>`) with a field key
 * and typography/color metadata for interactive inline editing.
 */
export function tagPdfField<T extends ReactElement>(
  key: string,
  style: PdfFieldStyleMeta,
  element: T
): T {
  fieldTagRegistry.set(element, { key, style });
  return element;
}

/**
 * Walks an unserialized Forme element tree and builds both the `sourceMap` for
 * `globalThis.__formeSourceMap` and a `fieldStyles` lookup map keyed by semantic field key.
 */
export function collectFormeSourceAndFieldMap(root: ReactNode): {
  sourceMap: WeakMap<object, FormeSourceLocation>;
  fieldStyles: Map<string, PdfFieldStyleMeta>;
} {
  const sourceMap = new WeakMap<object, FormeSourceLocation>();
  const fieldStyles = new Map<string, PdfFieldStyleMeta>();

  const walk = (node: ReactNode, activeKey: string | undefined) => {
    if (node == null || typeof node === 'boolean' || typeof node === 'string' || typeof node === 'number') {
      return;
    }
    if (Array.isArray(node)) {
      for (const child of node) {
        walk(child, activeKey);
      }
      return;
    }
    if (!isValidElement(node)) {
      return;
    }

    const ownKey = nodeTagRegistry.get(node);
    const ownField = fieldTagRegistry.get(node);
    const nextKey = ownKey ?? activeKey;

    if (ownField) {
      fieldStyles.set(ownField.key, ownField.style);
      const blockContext = nextKey ?? '';
      const ownMarker = ownKey ? '1' : '0';
      sourceMap.set(node, {
        file: `${NODE_FIELD_PREFIX}${ownField.key}|${blockContext}|${ownMarker}`,
        line: 1,
        column: 1,
      });
    } else if (ownKey) {
      sourceMap.set(node, { file: `${NODE_SOURCE_PREFIX}${ownKey}`, line: 1, column: 1 });
    } else if (activeKey && node.type !== Fragment) {
      sourceMap.set(node, { file: `${NODE_CONTENT_PREFIX}${activeKey}`, line: 1, column: 1 });
    }

    const props = node.props as { children?: ReactNode } | null | undefined;
    if (props && props.children !== undefined) {
      walk(props.children, nextKey);
    }
  };

  walk(root, undefined);
  return { sourceMap, fieldStyles };
}

/**
 * Walks an unserialized Forme element tree and builds a WeakMap suitable for
 * `globalThis.__formeSourceMap`. Tagged root elements receive `ez-node:<key>`
 * and their descendant elements receive `ez-in:<key>` for multi-page bounding unioning.
 */
export function collectFormeSourceMap(root: ReactNode): WeakMap<object, FormeSourceLocation> {
  return collectFormeSourceAndFieldMap(root).sourceMap;
}

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

function isValidBox(box: Box): boolean {
  return (
    Number.isFinite(box.x) &&
    Number.isFinite(box.y) &&
    Number.isFinite(box.width) &&
    Number.isFinite(box.height) &&
    Math.abs(box.x) < 1e6 &&
    Math.abs(box.y) < 1e6 &&
    Math.abs(box.width) < 1e6 &&
    Math.abs(box.height) < 1e6 &&
    box.width > 0 &&
    box.height > 0
  );
}

function unionBoxes(a: Box, b: Box): Box {
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  return {
    x,
    y,
    width: Math.max(a.x + a.width, b.x + b.width) - x,
    height: Math.max(a.y + a.height, b.y + b.height) - y,
  };
}

function addBlockAncestors(contents: Map<string, Box>, startKey: string, box: Box) {
  let ancestor = startKey;
  while (ancestor) {
    if (parseResumeNodeKey(ancestor)) {
      const existing = contents.get(ancestor);
      contents.set(ancestor, existing ? unionBoxes(existing, box) : box);
    }
    const slashIdx = ancestor.lastIndexOf('/');
    if (slashIdx <= 0) break;
    ancestor = ancestor.slice(0, slashIdx);
  }
}

/**
 * Extracts per-page bounding boxes (in PDF points) for every tagged header, section, item,
 * and inline-editable field from Forme's layout tree. When a block spans across multiple pages
 * and Forme omits the outer wrapper box, its box on each page is computed by unioning its
 * descendant elements' boxes.
 */
export function extractPageMap(
  layout: LayoutInfo,
  fieldStyles?: Map<string, PdfFieldStyleMeta>
): PageMap {
  const nodes: PageMapNode[] = [];
  const fields: PageMapFieldNode[] = [];

  layout.pages.forEach((page, pageIndex) => {
    const own = new Map<string, Box>();
    const contents = new Map<string, Box>();
    const fieldBoxes = new Map<string, Box>();

    const visit = (element: ElementInfo) => {
      const file = element.sourceLocation?.file;
      const box: Box = {
        x: element.x,
        y: element.y,
        width: element.width,
        height: element.height,
      };
      const valid = isValidBox(box);

      if (valid && file?.startsWith(NODE_FIELD_PREFIX)) {
        const payload = file.slice(NODE_FIELD_PREFIX.length);
        const [fieldKey, blockKey, isOwn] = payload.split('|');
        if (fieldKey && parseResumeFieldKey(fieldKey)) {
          const existing = fieldBoxes.get(fieldKey);
          fieldBoxes.set(fieldKey, existing ? unionBoxes(existing, box) : box);
        }
        if (blockKey) {
          if (isOwn === '1') {
            const existingOwn = own.get(blockKey);
            own.set(blockKey, existingOwn ? unionBoxes(existingOwn, box) : box);
          }
          addBlockAncestors(contents, blockKey, box);
        }
      } else if (valid && file?.startsWith(NODE_SOURCE_PREFIX)) {
        const key = file.slice(NODE_SOURCE_PREFIX.length);
        const existing = own.get(key);
        own.set(key, existing ? unionBoxes(existing, box) : box);
        addBlockAncestors(contents, key, box);
      } else if (valid && file?.startsWith(NODE_CONTENT_PREFIX)) {
        const key = file.slice(NODE_CONTENT_PREFIX.length);
        addBlockAncestors(contents, key, box);
      }

      if (Array.isArray(element.children)) {
        for (const child of element.children) {
          visit(child);
        }
      }
    };

    for (const element of page.elements) {
      visit(element);
    }

    for (const [key, contentBox] of contents) {
      const target = parseResumeNodeKey(key);
      if (target) {
        nodes.push({
          ...target,
          key,
          page: pageIndex,
          ...(own.get(key) ?? contentBox),
        });
      }
    }

    for (const [key, box] of fieldBoxes) {
      const target = parseResumeFieldKey(key);
      if (target) {
        fields.push({
          ...target,
          key,
          page: pageIndex,
          ...box,
          style: fieldStyles?.get(key) ?? DEFAULT_FIELD_STYLE,
        });
      }
    }
  });

  return {
    pages: layout.pages.map((p) => ({ width: p.width, height: p.height })),
    nodes,
    fields,
  };
}
