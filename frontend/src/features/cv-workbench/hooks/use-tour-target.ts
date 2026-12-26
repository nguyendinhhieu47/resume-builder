'use client';

import { useEffect, useEffectEvent, useState } from 'react';

import { TOUR, type TourStop } from '../lib/guide-flow';
import { createStopReport } from '../lib/stop-report';
import { STOP_SELECTORS, firstOnScreen, visiblePart, type Box } from '../lib/tour-geometry';

/** For the list of sections to come up when the tour starts elsewhere, and for a page that loads. */
const PATIENCE_MS = 1500;

function boxOf({ left, top, width, height }: DOMRect): Box {
  return { left, top, width, height };
}

function findStop(stop: TourStop): Box | null {
  const boxes = [...document.querySelectorAll(STOP_SELECTORS[stop])].map((element) => {
    const box = boxOf(element.getBoundingClientRect());
    // The list scrolls inside the panel, which cuts it off.
    const panel = element.closest('[data-editor-panel]')?.parentElement;
    return panel ? visiblePart(box, boxOf(panel.getBoundingClientRect())) : box;
  });
  return firstOnScreen(boxes, { width: window.innerWidth, height: window.innerHeight });
}

const isSame = (a: Box, b: Box) =>
  (['left', 'top', 'width', 'height'] as const).every((key) => a[key] === b[key]);

/**
 * Where a stop of the tour is, frame by frame: it moves with scrolling, resizing, the splitter and
 * a banner. `onStopsSeen` hears which stops the screen has, see `createStopReport`.
 */
export function useTourTarget(stop: TourStop, onStopsSeen: (stops: readonly TourStop[]) => void): Box | null {
  const [target, setTarget] = useState<Box | null>(null);
  const report = useEffectEvent(onStopsSeen);
  const follow = useEffectEvent(() => {
    const box = findStop(stop);
    // While it is not there the ring stays: the report takes the tour on, or it comes back.
    if (box) setTarget((last) => (last && isSame(last, box) ? last : box));
  });

  useEffect(() => {
    const worthTelling = createStopReport(PATIENCE_MS);
    let hasBegun = false;
    let frame = requestAnimationFrame(function measure(now) {
      const stops = worthTelling(
        TOUR.filter((candidate) => findStop(candidate) !== null),
        now,
      );
      if (stops) {
        hasBegun = true;
        report(stops);
      }
      if (hasBegun) follow();
      frame = requestAnimationFrame(measure);
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  return target;
}
