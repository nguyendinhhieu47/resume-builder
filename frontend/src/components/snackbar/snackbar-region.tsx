'use client';

/**
 * The part that is on every page: an empty live region, in the DOM before any text so that
 * screen readers announce the first message too. The snackbars themselves, with React Aria's
 * buttons, load when the first message is queued.
 */

import { lazy, Suspense, useSyncExternalStore, type ComponentType } from 'react';

import { snackbars, type QueuedSnackbar } from './snackbar-queue';
import styles from './snackbar.module.css';

type ListComponent = ComponentType<{ items: readonly QueuedSnackbar[] }>;

// If the chunk cannot be fetched, a lost message is better than a crashed page.
const SnackbarList = lazy<ListComponent>(() =>
  import('./snackbar-list').then(
    (module) => ({ default: module.SnackbarList }),
    () => ({ default: () => null }),
  ),
);

const NONE: readonly QueuedSnackbar[] = [];
const getServerSnapshot = () => NONE;

export function SnackbarRegion({ 'aria-label': ariaLabel }: { 'aria-label': string }) {
  const items = useSyncExternalStore(snackbars.subscribe, snackbars.getSnapshot, getServerSnapshot);

  return (
    <div
      className={styles.region}
      role="status"
      aria-label={ariaLabel}
      // Keeps it reachable and announced while a React Aria modal is open.
      data-react-aria-top-layer="true"
    >
      {items.length > 0 ? (
        <Suspense>
          <SnackbarList items={items} />
        </Suspense>
      ) : null}
    </div>
  );
}
