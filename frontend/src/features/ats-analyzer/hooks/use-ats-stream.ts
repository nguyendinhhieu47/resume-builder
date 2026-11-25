/**
 * @file use-ats-stream.ts
 * @description Custom hook subscribing to the real-time ATS analysis progress stream.
 *
 * Utilizes `createSSEConnection` from `src/lib/sse-client.ts` to receive
 * live stage updates during CV evaluation.
 */

'use client';

import { useState, useEffect } from 'react';

import type { AtsProgressEvent } from '@/contracts/ats-report.contract';
import { createSSEConnection } from '@/lib/sse-client';
import { generateMockAtsEvents } from '@/mocks';

/**
 * State for ATS streaming analysis.
 */
export interface AtsStreamState {
  currentEvent: AtsProgressEvent | null;
  isStreaming: boolean;
  isComplete: boolean;
  error: string | null;
}

/**
 * Hook to stream live ATS analysis progress for a specific CV.
 *
 * @param cvId - The CV ID to analyze
 * @param enabled - Whether to start streaming immediately
 * @returns Current streaming state and lifecycle helpers
 */
export function useAtsStream(cvId: string, enabled = true): AtsStreamState {
  const [state, setState] = useState<AtsStreamState>({
    currentEvent: null,
    isStreaming: enabled,
    isComplete: false,
    error: null,
  });

  useEffect(() => {
    if (!enabled || !cvId) return;

    const connection = createSSEConnection<AtsProgressEvent>(`/ats/stream/${cvId}`, {
      onMessage: (event) => {
        setState((prev) => ({
          ...prev,
          currentEvent: event,
          isComplete: event.stage === 'complete',
        }));
      },
      onError: () => {
        setState((prev) => ({
          ...prev,
          error: 'Connection to ATS analysis stream interrupted.',
          isStreaming: false,
        }));
      },
      onClose: () => {
        setState((prev) => ({ ...prev, isStreaming: false }));
      },
      mockEvents: () => generateMockAtsEvents(),
    });

    return () => {
      connection.close();
    };
  }, [cvId, enabled]);

  return state;
}
