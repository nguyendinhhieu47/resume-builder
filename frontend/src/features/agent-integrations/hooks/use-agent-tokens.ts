'use client';

import { useCallback, useEffect, useState } from 'react';
import type { z } from 'zod';
import {
  AgentAuditListSchema,
  AgentTokenListSchema,
  IssuedAgentTokenSchema,
  type AgentToken,
  type IssuedAgentToken,
} from '@/contracts/agent.contract';
import { ApiError, apiClient } from '@/lib/api-client';
import { ensureSession } from '@/lib/auth/ensure-session';
import { hasActiveClientSession } from '@/lib/workspace/types';

export type ListStatus = 'loading' | 'ready' | 'error';

/** A list read from the server. A failed read is reported, never shown as an empty list. */
function useServerList<T>(endpoint: string, schema: z.ZodType<{ items: T[] }>) {
  // Without a session there is nothing to ask for.
  const [enabled] = useState(hasActiveClientSession);
  const [items, setItems] = useState<T[]>([]);
  const [status, setStatus] = useState<ListStatus>(enabled ? 'loading' : 'ready');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!enabled && attempt === 0) return;
    let active = true;
    apiClient(endpoint, { schema, cache: 'no-store' })
      .then((res) => {
        if (!active) return;
        setItems(res.items);
        setStatus('ready');
      })
      .catch(() => {
        if (active) setStatus('error');
      });
    return () => {
      active = false;
    };
  }, [endpoint, schema, enabled, attempt]);

  const retry = useCallback(() => {
    setStatus('loading');
    setAttempt((n) => n + 1);
  }, []);
  /** Reads again while what is on screen stays. */
  const refresh = useCallback(() => setAttempt((n) => n + 1), []);

  return { items, setItems, status, retry, refresh };
}

function useAgentTokens(endpoint: '/me/tokens' | '/agent/pairings') {
  const { items, setItems, status, retry, refresh } = useServerList<AgentToken>(
    endpoint,
    AgentTokenListSchema
  );

  const create = useCallback(
    async (body: object): Promise<IssuedAgentToken> => {
      await ensureSession();
      try {
        const issued = await apiClient(endpoint, {
          method: 'POST',
          body,
          schema: IssuedAgentTokenSchema,
        });
        setItems((prev) => [issued.token, ...prev]);
        return issued;
      } finally {
        // The server's list is the truth: the answer can be lost after the key was made, and an
        // earlier read still on its way would not have the new one.
        refresh();
      }
    },
    [endpoint, setItems, refresh]
  );

  /** Drops the key from the list only once the server has confirmed it is gone. */
  const revoke = useCallback(
    async (id: string) => {
      try {
        await apiClient(`${endpoint}/${encodeURIComponent(id)}`, { method: 'DELETE' });
      } catch (err) {
        // 404: it is already revoked.
        if (!(err instanceof ApiError && err.status === 404)) throw err;
      }
      setItems((prev) => prev.filter((token) => token.id !== id));
    },
    [endpoint, setItems]
  );

  return { tokens: items, status, retry, create, revoke };
}

/** Long-lived keys, made on the AI Agents page. */
export function useAgentPats() {
  return useAgentTokens('/me/tokens');
}

/** Short-lived keys, made from the CV builder. */
export function useAgentPairings() {
  return useAgentTokens('/agent/pairings');
}

export function useAgentActivity() {
  const { items, status, retry } = useServerList('/agent/activity', AgentAuditListSchema);
  return { logs: items, status, retry };
}
