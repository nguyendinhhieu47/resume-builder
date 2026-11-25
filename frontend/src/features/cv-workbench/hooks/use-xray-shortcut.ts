/**
 * @file use-xray-shortcut.ts
 * @description Custom hook to listen for the global [Alt + X] shortcut.
 *
 * Toggles machine AST / X-Ray inspection view across the CV builder canvas.
 */

'use client';

import { useEffect, useState, useCallback } from 'react';

/**
 * Hook to manage X-Ray inspection mode and keyboard shortcut toggle.
 *
 * @param initialValue - Initial state of X-Ray mode (default: false)
 * @returns Tuple of [isXrayActive, toggleXray]
 */
export function useXrayShortcut(initialValue = false): [boolean, () => void] {
  const [isXrayActive, setIsXrayActive] = useState(initialValue);

  const toggleXray = useCallback(() => {
    setIsXrayActive((prev) => !prev);
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      // Trigger toggle when Alt + X (or Option + X on macOS) is pressed
      if (event.altKey && (event.key === 'x' || event.key === 'X')) {
        event.preventDefault();
        toggleXray();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [toggleXray]);

  return [isXrayActive, toggleXray];
}
