/**
 * @file theme.ts
 * @description Theme management hook for tactile schematic dark/light mode switching.
 *
 * Implements useSyncExternalStore to subscribe to theme state and persist to localStorage
 * without incurring react-hooks/set-state-in-effect issues.
 */

'use client';

import { useCallback, useSyncExternalStore } from 'react';

import { DEFAULT_THEME, resolveTheme, type Theme } from './theme-bootstrap';

export type { Theme };

let currentTheme: Theme = DEFAULT_THEME;
const listeners = new Set<() => void>();

function notify(): void {
  for (const listener of listeners) {
    listener();
  }
}

function getSnapshot(): Theme {
  return currentTheme;
}

function getServerSnapshot(): Theme {
  return DEFAULT_THEME;
}

function subscribe(callback: () => void): () => void {
  listeners.add(callback);
  return () => {
    listeners.delete(callback);
  };
}

// Client-side bootstrap
if (typeof window !== 'undefined') {
  try {
    currentTheme = resolveTheme(localStorage.getItem('theme'));
  } catch {
    currentTheme = DEFAULT_THEME;
  }
  document.documentElement.setAttribute('data-theme', currentTheme);
}

/**
 * Custom hook returning current active theme ('light' | 'dark'),
 * toggle function, and hydration mount state.
 */
export function useTheme() {
  const theme = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  );

  const toggleTheme = useCallback(() => {
    const next: Theme = currentTheme === 'dark' ? 'light' : 'dark';
    currentTheme = next;
    if (typeof document !== 'undefined') {
      document.documentElement.setAttribute('data-theme', next);
    }
    try {
      localStorage.setItem('theme', next);
    } catch {
      // Ignore storage errors in restrictive environments
    }
    notify();
  }, []);

  return { theme, toggleTheme, mounted };
}
