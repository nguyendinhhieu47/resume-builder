'use client';

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from 'react';

import { cx } from '@/lib/cx';

import { DEFAULT_SPLIT_RATIO, clampSplitRatio, ratioAtPointer, ratioForKey, splitBounds } from './split-ratio';
import styles from './split-pane.module.css';

export interface SplitPaneProps {
  panel: ReactNode;
  /** Over the panel's frame, in its place while it scrolls. */
  panelCorner?: ReactNode;
  preview: ReactNode;
  view: 'both' | 'preview';
  storageKey: string;
  /** Until someone moves the splitter, and again after a double click. */
  defaultRatio?: number;
  splitterLabel: string;
  /** A new value scrolls the panel back to its top. */
  panelKey: string;
}

function readStored(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null; // Storage can be blocked.
  }
}

function store(key: string, ratio: number) {
  try {
    localStorage.setItem(key, ratio.toFixed(1));
  } catch {
    // The choice then lasts until the page closes.
  }
}

const noSubscription = () => () => {};

/**
 * The work panel and the preview, side by side with a splitter from 900px, one at a time below.
 * Both stay mounted; CSS hides the one that is not shown.
 */
export function SplitPane({
  panel,
  panelCorner,
  preview,
  view,
  storageKey,
  defaultRatio = DEFAULT_SPLIT_RATIO,
  splitterLabel,
  panelKey,
}: SplitPaneProps) {
  const panelId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  // Where the pointer has dragged to, until it lets go. `null` while the pointer is down but still.
  const drag = useRef<{ pointerId: number; ratio: number | null } | null>(null);

  const stored = useSyncExternalStore(noSubscription, () => readStored(storageKey), () => null);
  const [chosen, setChosen] = useState<number | null>(null);
  const [width, setWidth] = useState(0);
  const [isDragging, setDragging] = useState(false);

  const bounds = splitBounds(width);
  const ratio = Math.min(Math.max(chosen ?? clampSplitRatio(stored, defaultRatio), bounds.min), bounds.max);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(root);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (panelRef.current) panelRef.current.scrollTop = 0;
  }, [panelKey]);

  const choose = useCallback(
    (next: number) => {
      setChosen(next);
      store(storageKey, next);
    },
    [storageKey],
  );

  // Pointer capture sends every later event here, so there are no window listeners to remove.
  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    // A second finger neither takes over the drag nor starts another one.
    if (event.button !== 0 || drag.current) return;
    event.preventDefault(); // No text selection while dragging.
    event.currentTarget.focus({ preventScroll: true });
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { pointerId: event.pointerId, ratio: null };
    setDragging(true);
  };

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const root = rootRef.current;
    if (!root || drag.current?.pointerId !== event.pointerId) return;
    const rect = root.getBoundingClientRect();
    const next = ratioAtPointer(event.clientX, rect.left, rect.width, splitBounds(rect.width));
    drag.current.ratio = next;
    setChosen(next);
  };

  // Release, cancel and a hidden splitter all end in lostpointercapture.
  const handleDragEnd = (event: PointerEvent<HTMLDivElement>) => {
    if (drag.current?.pointerId !== event.pointerId) return;
    const moved = drag.current.ratio;
    drag.current = null;
    setDragging(false);
    if (moved !== null) store(storageKey, moved);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const next = ratioForKey(event.key, ratio, bounds);
    if (next === null) return;
    event.preventDefault();
    choose(next);
  };

  return (
    <div
      ref={rootRef}
      className={cx(styles.split, view === 'preview' && styles.previewOnly, isDragging && styles.dragging)}
      style={{ ['--split-ratio' as string]: ratio }}
    >
      <div className={cx(styles.side, panelCorner != null && styles.withCorner)}>
        <div ref={panelRef} id={panelId} className={styles.panel}>
          {panel}
        </div>
        {panelCorner != null ? (
          <div className={styles.corner} data-panel-corner="">
            {panelCorner}
          </div>
        ) : null}
      </div>
      <div
        className={styles.splitter}
        role="separator"
        tabIndex={0}
        aria-label={splitterLabel}
        aria-orientation="vertical"
        aria-controls={panelId}
        aria-valuenow={Math.round(ratio)}
        aria-valuemin={Math.round(bounds.min)}
        aria-valuemax={Math.round(bounds.max)}
        title={splitterLabel}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onLostPointerCapture={handleDragEnd}
        onDoubleClick={() => choose(defaultRatio)}
        onKeyDown={handleKeyDown}
      >
        <span className={styles.handle} aria-hidden="true" />
      </div>
      <div className={styles.preview}>{preview}</div>
    </div>
  );
}
