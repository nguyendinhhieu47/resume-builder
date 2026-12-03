/**
 * @file page-map.ts
 * @description Semantic node tagging and Forme layout bounding-box extraction
 * for two-way interactive focus sync between the PDF live preview and the editor.
 */

import { Fragment, isValidElement, type ReactElement, type ReactNode } from 'react';
import type { ElementInfo, LayoutInfo } from '@formepdf/core';

export const NODE_SOURCE_PREFIX = 'ez-node:';
export const NODE_CONTENT_PREFIX = 'ez-in:';

export type PageMapTarget =
  | { kind: 'header' }
  | { kind: 'section'; sectionId: string }
  | { kind: 'item'; sectionId: string; itemId: string };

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

export interface PageMap {
  pages: { width: number; height: number }[];
  nodes: PageMapNode[];
}

export interface FormeSourceLocation {
  file: string;
  line: number;
  column: number;
}

export const pdfNodeKeys = {
  header: (): string => 'header',
  summary: (): string => 'header-summary',
  section: (sectionId: string): string => `section/${encodeURIComponent(sectionId)}`,
  item: (sectionId: string, itemId: string): string =>
    `section/${encodeURIComponent(sectionId)}/item/${encodeURIComponent(itemId)}`,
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

const nodeTagRegistry = new WeakMap<object, string>();

/**
 * Associates a concrete Forme ReactElement (e.g. `<View>` or `<Text>`) with a semantic key
 * so `collectFormeSourceMap` can inject `sourceLocation` for Forme layout extraction.
 */
export function tagPdfNode<T extends ReactElement>(key: string, element: T): T {
  nodeTagRegistry.set(element, key);
  return element;
}

/**
 * Walks an unserialized Forme element tree and builds a WeakMap suitable for
 * `globalThis.__formeSourceMap`. Tagged root elements receive `ez-node:<key>`
 * and their descendant elements receive `ez-in:<key>` for multi-page bounding unioning.
 */
export function collectFormeSourceMap(root: ReactNode): WeakMap<object, FormeSourceLocation> {
  const sourceMap = new WeakMap<object, FormeSourceLocation>();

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
    const nextKey = ownKey ?? activeKey;

    if (ownKey) {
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
  return sourceMap;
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

/**
 * Extracts per-page bounding boxes (in PDF points) for every tagged header, section, and item
 * from Forme's layout tree. When a block spans across multiple pages and Forme omits the outer
 * wrapper box, its box on each page is computed by unioning its descendant elements' boxes.
 */
export function extractPageMap(layout: LayoutInfo): PageMap {
  const nodes: PageMapNode[] = [];

  layout.pages.forEach((page, pageIndex) => {
    const own = new Map<string, Box>();
    const contents = new Map<string, Box>();

    const visit = (element: ElementInfo) => {
      const file = element.sourceLocation?.file;
      const box: Box = {
        x: element.x,
        y: element.y,
        width: element.width,
        height: element.height,
      };
      const valid = isValidBox(box);

      if (valid && file?.startsWith(NODE_SOURCE_PREFIX)) {
        const key = file.slice(NODE_SOURCE_PREFIX.length);
        const existing = own.get(key);
        own.set(key, existing ? unionBoxes(existing, box) : box);
      }

      if (
        valid &&
        file &&
        (file.startsWith(NODE_SOURCE_PREFIX) || file.startsWith(NODE_CONTENT_PREFIX))
      ) {
        let ancestor = file.slice(file.indexOf(':') + 1);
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
  });

  return {
    pages: layout.pages.map((p) => ({ width: p.width, height: p.height })),
    nodes,
  };
}
