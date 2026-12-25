'use client';

/**
 * The part that is on every page: an empty live region, in the DOM before any text so that
 * screen readers announce the first message too. The snackbars themselves, with React Aria's
 * buttons, load when the first message is queued.
 */

import { useEffect, useRef, useState, useSyncExternalStore, type ComponentType } from 'react';

import { snackbars, type QueuedSnackbar } from './snackbar-queue';
import styles from './snackbar.module.css';

type ListComponent = ComponentType<{ items: readonly QueuedSnackbar[] }>;

/** Above and below the messages in a full-screen dialog. */
const GAPS_PX = 16;
const NONE: readonly QueuedSnackbar[] = [];
const getServerSnapshot = () => NONE;

export function SnackbarRegion({ 'aria-label': ariaLabel }: { 'aria-label': string }) {
  const items = useSyncExternalStore(snackbars.subscribe, snackbars.getSnapshot, getServerSnapshot);
  const [List, setList] = useState<ListComponent | null>(null);
  const region = useRef<HTMLDivElement>(null);
  const isShown = List !== null && items.length > 0;

  // Not React.lazy, which would remember a failed load for the whole session.
  useEffect(() => {
    if (List || items.length === 0) return;
    import('./snackbar-list').then(
      (module) => setList(() => module.SnackbarList),
      // These are lost; closing them lets the next message try again.
      () => items.forEach((item) => snackbars.close(item.id)),
    );
  }, [List, items]);

  // A full-screen dialog leaves this much free, so that no message lies over a field.
  useEffect(() => {
    const element = region.current;
    if (!isShown || !element) return;
    const root = document.documentElement;
    const observer = new ResizeObserver(() => root.style.setProperty('--snackbar-room', `${element.offsetHeight + GAPS_PX}px`));
    observer.observe(element);
    return () => {
      observer.disconnect();
      root.style.removeProperty('--snackbar-room');
    };
  }, [isShown]);

  return (
    <div
      ref={region}
      className={styles.region}
      role="status"
      aria-label={ariaLabel}
      // Keeps it reachable and announced while a React Aria modal is open.
      data-react-aria-top-layer="true"
    >
      {List ? <List items={items} /> : null}
    </div>
  );
}
