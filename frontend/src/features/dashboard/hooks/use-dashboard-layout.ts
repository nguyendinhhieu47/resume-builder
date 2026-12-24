'use client';

import { useSyncExternalStore } from 'react';

export type DashboardLayout = 'grid' | 'list';

const STORAGE_KEY = 'ezcv_dashboard_layout';
const listeners = new Set<() => void>();
/** Also the choice of this visit where storage is blocked. */
let chosen: DashboardLayout | null = null;

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

function getSnapshot(): DashboardLayout {
  if (!chosen) {
    try {
      chosen = window.localStorage.getItem(STORAGE_KEY) === 'list' ? 'list' : 'grid';
    } catch {
      chosen = 'grid';
    }
  }
  return chosen;
}

function setLayout(layout: DashboardLayout): void {
  chosen = layout;
  try {
    window.localStorage.setItem(STORAGE_KEY, layout);
  } catch {
    // Kept for this visit.
  }
  listeners.forEach((listener) => listener());
}

/** Grid or list, remembered in this browser. */
export function useDashboardLayout() {
  const layout = useSyncExternalStore(subscribe, getSnapshot, () => 'grid' as const);
  return [layout, setLayout] as const;
}
