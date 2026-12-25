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
import { apiClient } from '@/lib/api-client';
import { ensureSession } from '@/lib/auth/ensure-session';
import { hasActiveClientSession } from '@/lib/workspace/types';
import { isAlreadyRevoked, isSignedOut, needsGuestSession } from '../lib/session';

export type ListStatus = 'loading' | 'ready' | 'error';

/** Called when the server says nobody is signed in. Must keep its identity between renders. */
export type OnSignedOut = () => void;

/** A list read from the server. A failed read is reported, never shown as an empty list. */
function useServerList<T>(
  endpoint: string,
  schema: z.ZodType<{ items: T[] }>,
  onSignedOut?: OnSignedOut
) {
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
      .catch((err) => {
        if (!active) return;
        setStatus('error');
        if (isSignedOut(err)) onSignedOut?.();
      });
    return () => {
      active = false;
    };
  }, [endpoint, schema, enabled, attempt, onSignedOut]);

  const retry = useCallback(() => {
    setStatus('loading');
    setAttempt((n) => n + 1);
  }, []);
  /** Reads again while what is on screen stays. */
  const refresh = useCallback(() => setAttempt((n) => n + 1), []);

  return { items, setItems, status, retry, refresh };
}

function useAgentTokens(endpoint: '/me/tokens' | '/agent/pairings', onSignedOut?: OnSignedOut) {
  const { items, setItems, status, retry, refresh } = useServerList<AgentToken>(
    endpoint,
    AgentTokenListSchema,
    onSignedOut
  );

  const create = useCallback(
    async (body: object): Promise<IssuedAgentToken> => {
      try {
        if (needsGuestSession(endpoint)) await ensureSession();
        const issued = await apiClient(endpoint, {
          method: 'POST',
          body,
          schema: IssuedAgentTokenSchema,
        });
        setItems((prev) => [issued.token, ...prev]);
        return issued;
      } catch (err) {
        if (isSignedOut(err)) onSignedOut?.();
        throw err;
      } finally {
        // The server's list is the truth: the answer can be lost after the key was made, and an
        // earlier read still on its way would not have the new one.
        refresh();
      }
    },
    [endpoint, setItems, refresh, onSignedOut]
  );

  /** Drops the key from the list only once the server has confirmed it is gone. */
  const revoke = useCallback(
    async (id: string) => {
      try {
        await apiClient(`${endpoint}/${encodeURIComponent(id)}`, { method: 'DELETE' });
      } catch (err) {
        if (!isAlreadyRevoked(err)) {
          if (isSignedOut(err)) onSignedOut?.();
          throw err;
        }
      }
      setItems((prev) => prev.filter((token) => token.id !== id));
    },
    [endpoint, setItems, onSignedOut]
  );

  return { tokens: items, status, retry, create, revoke };
}

/** Long-lived keys, made on the AI Agents page. */
export function useAgentPats(onSignedOut?: OnSignedOut) {
  return useAgentTokens('/me/tokens', onSignedOut);
}

/** Short-lived keys, made from the CV builder. */
export function useAgentPairings(onSignedOut?: OnSignedOut) {
  return useAgentTokens('/agent/pairings', onSignedOut);
}

export function useAgentActivity(onSignedOut?: OnSignedOut) {
  const { items, status, retry } = useServerList('/agent/activity', AgentAuditListSchema, onSignedOut);
  return { logs: items, status, retry };
}
