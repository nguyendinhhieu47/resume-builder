/**
 * @file tour-geometry.ts
 * @description Where the ring and the bubble of the tour go, in pixels of the screen.
 */

import type { TourStop } from './guide-flow';

export interface Size {
  width: number;
  height: number;
}

export interface Box extends Size {
  left: number;
  top: number;
}

/** A place can be there twice, for wide and for narrow screens; CSS shows one of them. */
export const STOP_SELECTORS: Record<TourStop, string> = {
  sections: '[data-tour="sections"]',
  templates: '[data-navigation-id="templates"]',
  check: '[data-navigation-id="ats"]',
  pdf: '[data-tour="pdf"]',
};

const RING_ROOM = 8;
const RING_TO_EDGE = 4;
const BUBBLE_TO_EDGE = 8;
const BUBBLE_TO_RING = 12;

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(value, max));

/** What is left of `box` inside `frame`; without a size when it is outside. */
export function visiblePart(box: Box, frame: Box): Box {
  const left = Math.max(box.left, frame.left);
  const top = Math.max(box.top, frame.top);
  return {
    left,
    top,
    width: Math.max(0, Math.min(box.left + box.width, frame.left + frame.width) - left),
    height: Math.max(0, Math.min(box.top + box.height, frame.top + frame.height) - top),
  };
}

export function firstOnScreen(boxes: Box[], screen: Size): Box | null {
  const isSeen = (box: Box) => {
    const { width, height } = visiblePart(box, { left: 0, top: 0, ...screen });
    return width > 0 && height > 0;
  };
  return boxes.find(isSeen) ?? null;
}

export function ringAround(target: Box, screen: Size): Box {
  return visiblePart(
    {
      left: target.left - RING_ROOM,
      top: target.top - RING_ROOM,
      width: target.width + 2 * RING_ROOM,
      height: target.height + 2 * RING_ROOM,
    },
    {
      left: RING_TO_EDGE,
      top: RING_TO_EDGE,
      width: screen.width - 2 * RING_TO_EDGE,
      height: screen.height - 2 * RING_TO_EDGE,
    },
  );
}

/** Right of the ring, below, above or left of it; where nothing has room, at the bottom over it. */
export function placeBubble(ring: Box, bubble: Size, screen: Size): { left: number; top: number } {
  const maxLeft = screen.width - bubble.width - BUBBLE_TO_EDGE;
  const maxTop = screen.height - bubble.height - BUBBLE_TO_EDGE;
  const alongLeft = clamp(ring.left, BUBBLE_TO_EDGE, maxLeft);
  const alongTop = clamp(ring.top, BUBBLE_TO_EDGE, maxTop);

  const places = [
    { left: ring.left + ring.width + BUBBLE_TO_RING, top: alongTop },
    { left: alongLeft, top: ring.top + ring.height + BUBBLE_TO_RING },
    { left: alongLeft, top: ring.top - bubble.height - BUBBLE_TO_RING },
    { left: ring.left - bubble.width - BUBBLE_TO_RING, top: alongTop },
  ];
  const hasRoom = ({ left, top }: { left: number; top: number }) =>
    left >= BUBBLE_TO_EDGE && left <= maxLeft && top >= BUBBLE_TO_EDGE && top <= maxTop;

  return places.find(hasRoom) ?? { left: alongLeft, top: Math.max(BUBBLE_TO_EDGE, maxTop) };
}
