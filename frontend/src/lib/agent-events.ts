'use client';

import { useEffect, useRef, useState } from 'react';
import { AgentEventSchema, type AgentEventPayload } from '@/contracts/agent.contract';
import { hasActiveClientSession } from '@/lib/workspace/types';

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

    const source = new EventSource('/api/proxy/events', { withCredentials: true });

    const handleMessage = (evt: MessageEvent) => {
      try {
        const parsed = AgentEventSchema.safeParse(JSON.parse(evt.data));
        if (parsed.success) {
          onEventRef.current(parsed.data);
        }
      } catch {
        // Ignore malformed event frames
      }
    };

    source.addEventListener('document.updated', handleMessage);
    source.addEventListener('agent.connected', handleMessage);

    return () => {
      source.removeEventListener('document.updated', handleMessage);
      source.removeEventListener('agent.connected', handleMessage);
      source.close();
    };
  }, [enabled, sessionTick]);
}
