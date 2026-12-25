/**
 * @file canvas-fields.ts
 * @description Which box on the page an open field has. The page is drawn a moment after the CV
 * changes, so for that moment its map still describes the CV as it was.
 */

import type { CvDetail } from '@/contracts/cv.contract';
import {
  parseResumeFieldKey,
  type PageMap,
  type PageMapFieldNode,
  type PageMapFieldTarget,
} from '../../../../lib/pdf-engine/page-map.ts';
import { skillEntryId } from '../../lib/editor-selection.ts';

type BulletNode = Extract<PageMapFieldNode, { kind: 'itemHighlight' }>;

const isBullet = (node: PageMapFieldNode | null | undefined): node is BulletNode => node?.kind === 'itemHighlight';

/**
 * The box of the open field. One that is not on the page, because its text was cleared or because
 * the bullet is new, gets a stand-in: without one the input would go away, and with it whatever
 * is typed until the page is drawn again.
 */
export function fieldNodeFor(
  key: string | null,
  map: PageMap,
  last: PageMapFieldNode | null
): PageMapFieldNode | undefined {
  if (!key) return undefined;
  const found = map.fields.find((field) => field.key === key);
  if (found) return found;

  const lastPage = Math.max(0, map.pages.length - 1);
  if (last?.key === key) return { ...last, page: Math.min(last.page, lastPage) };

  const target = parseResumeFieldKey(key);
  if (target?.kind !== 'itemHighlight') return undefined;

  // The last one: a bullet or an entry can go on over the page's end.
  const above = [last, ...map.fields]
    .filter(isBullet)
    .filter(
      ({ sectionId, itemId, index }) =>
        sectionId === target.sectionId && itemId === target.itemId && index === target.index - 1
    )
    .at(-1);
  if (above) {
    const { fontSizePt, lineHeight = 1.28 } = above.style;
    return {
      ...above,
      ...target,
      key,
      page: Math.min(above.page, lastPage),
      y: above.y + above.height + 1,
      height: fontSizePt * lineHeight,
    };
  }

  const entry = map.nodes
    .filter((node) => node.kind === 'item' && node.sectionId === target.sectionId && node.itemId === target.itemId)
    .at(-1);
  const sample = map.fields.find(isBullet);
  if (!entry || !sample) return undefined;
  return { ...sample, ...target, key, page: entry.page, y: entry.y + entry.height };
}

/** False for a field whose entry or bullet was removed, or hidden from the PDF, in the meantime. */
export function isFieldInCv(cv: CvDetail, target: PageMapFieldTarget): boolean {
  if (target.kind === 'headerField' || target.kind === 'sectionTitle') return true;
  const entries = cv.content[target.sectionId as keyof CvDetail['content']];
  if (!Array.isArray(entries)) return false;
  const entry = (entries as Array<{ id?: string; hidden?: boolean; highlights?: string[] }>).find(
    (item, index) =>
      (target.sectionId === 'skills' ? skillEntryId(item, index) : item.id || String(index)) === target.itemId
  );
  if (!entry || entry.hidden) return false;
  return target.kind !== 'itemHighlight' || target.index < (entry.highlights?.length ?? 0);
}

export interface BulletRef {
  sectionId: string;
  itemId: string;
  index: number;
}

/** A bullet that was added at `index`, or removed from it. */
export type BulletChange = BulletRef & { change: 'added' | 'removed' };

/** The index a bullet drawn on the page has now, after `changes`; null when it is gone. */
export function currentBulletIndex(drawn: BulletRef, changes: readonly BulletChange[]): number | null {
  let index = drawn.index;
  for (const { sectionId, itemId, index: at, change } of changes) {
    if (sectionId !== drawn.sectionId || itemId !== drawn.itemId) continue;
    if (change === 'added') {
      if (at <= index) index += 1;
    } else if (at === index) {
      return null;
    } else if (at < index) {
      index -= 1;
    }
  }
  return index;
}
