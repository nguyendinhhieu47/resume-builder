'use client';

/**
 * The part that is on every page: an empty live region, in the DOM before any text so that
 * screen readers announce the first message too. The snackbars themselves, with React Aria's
 * buttons, load when the first message is queued.
 */

import { useEffect, useState, useSyncExternalStore, type ComponentType } from 'react';

import { snackbars, type QueuedSnackbar } from './snackbar-queue';
import styles from './snackbar.module.css';

type ListComponent = ComponentType<{ items: readonly QueuedSnackbar[] }>;

const NONE: readonly QueuedSnackbar[] = [];
const getServerSnapshot = () => NONE;

export function SnackbarRegion({ 'aria-label': ariaLabel }: { 'aria-label': string }) {
  const items = useSyncExternalStore(snackbars.subscribe, snackbars.getSnapshot, getServerSnapshot);
  const [List, setList] = useState<ListComponent | null>(null);

  // Not React.lazy, which would remember a failed load for the whole session.
  useEffect(() => {
    if (List || items.length === 0) return;
    import('./snackbar-list').then(
      (module) => setList(() => module.SnackbarList),
      // These are lost; closing them lets the next message try again.
      () => items.forEach((item) => snackbars.close(item.id)),
    );
  }, [List, items]);

  return (
    <div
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
