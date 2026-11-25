/**
 * @file use-orthogonal-trace.ts
 * @description Custom hook for tracking cursor orthogonal coordinates on the canvas.
 *
 * Provides normalized (x, y) coordinates for technical crosshair alignment
 * and bounding box snapping.
 */

'use client';

import { useState, useCallback, type MouseEvent } from 'react';

/**
 * Coordinate state for canvas orthogonal tracing.
 */
export interface TraceCoordinates {
  x: number;
  y: number;
}

/**
 * Hook to capture mouse movement on the workbench canvas.
 *
 * @returns Object with current coordinates and mouse move handler
 */
export function useOrthogonalTrace() {
  const [coordinates, setCoordinates] = useState<TraceCoordinates>({ x: 0, y: 0 });

  const handleMouseMove = useCallback((e: MouseEvent<HTMLElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    setCoordinates({
      x: Math.round(e.clientX - rect.left),
      y: Math.round(e.clientY - rect.top),
    });
  }, []);

  return {
    coordinates,
    handleMouseMove,
  };
}
