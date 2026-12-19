'use client';

import { useEffect, useRef, useState } from 'react';
import { AgentActivityBaselineSchema, AgentActivityPageSchema, type AgentEventPayload } from '@/contracts/agent.contract';
import { apiClient } from '@/lib/api-client';
import {
  activityToEvent,
  createActivityPoller,
  type AgentActivityPage,
} from '@/lib/agent-activity-poller';
import { hasActiveClientSession } from '@/lib/workspace/types';

export { createActivityPoller } from '@/lib/agent-activity-poller';

const PAGE_LIMIT = 50;

/**
 * Cursor-based fetch for the poller. The first call (no cursor) only establishes a baseline so
 * historic activity is not replayed as live events.
 */
async function fetchActivityPage(since?: string): Promise<AgentActivityPage> {
  if (!since) {
    const res = await apiClient('/agent/activity?limit=1', {
      schema: AgentActivityBaselineSchema,
      cache: 'no-store',
    });
    // The server supplies the baseline cursor; the client clock is never used.
    return { items: [], nextSince: res.cursor };
  }
  return apiClient(`/agent/activity?since=${encodeURIComponent(since)}&limit=${PAGE_LIMIT}`, {
    schema: AgentActivityPageSchema,
    cache: 'no-store',
  });
}

export interface UseAgentEventsOptions {
  enabled?: boolean;
  onEvent: (event: AgentEventPayload) => void;
}

export function useAgentEvents({ enabled = true, onEvent }: UseAgentEventsOptions): void {
  const onEventRef = useRef(onEvent);
  const [sessionTick, setSessionTick] = useState(0);

  useEffect(() => {
    onEventRef.current = onEvent;
  }, [onEvent]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleSessionChange = () => setSessionTick((n) => n + 1);
    window.addEventListener('ezcv:session-changed', handleSessionChange);
    return () => window.removeEventListener('ezcv:session-changed', handleSessionChange);
  }, []);

  useEffect(() => {
    if (!enabled || typeof window === 'undefined' || !hasActiveClientSession()) {
      return;
    }

    const poller = createActivityPoller({
      fetchActivity: fetchActivityPage,
      onEvent: (entry) => {
        const event = activityToEvent(entry);
        if (event) onEventRef.current(event);
      },
    });
    poller.start();
    return () => poller.stop();
  }, [enabled, sessionTick]);
}
