'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  AgentAuditListSchema,
  AgentTokenListSchema,
  IssuedAgentTokenSchema,
  type AgentAuditLog,
  type AgentToken,
  type IssuedAgentToken,
} from '@/contracts/agent.contract';
import { apiClient } from '@/lib/api-client';
import { ensureSession } from '@/lib/auth/ensure-session';
import { hasActiveClientSession } from '@/lib/workspace/types';

export function useAgentPairings() {
  const [pairings, setPairings] = useState<AgentToken[]>([]);
  const [loading, setLoading] = useState(false);

  const refresh = useCallback(async () => {
    if (!hasActiveClientSession()) {
      setPairings([]);
      return;
    }
    setLoading(true);
    try {
      const res = await apiClient('/agent/pairings', {
        schema: AgentTokenListSchema,
        cache: 'no-store',
      });
      setPairings(res.items);
    } catch {
      // Ignore transient errors
    } finally {
      setLoading(false);
    }
  }, []);

  const createPairing = useCallback(
    async (input: { name?: string; documentId?: string | null; scopes?: string[] }): Promise<IssuedAgentToken> => {
      await ensureSession();
      const issued = await apiClient('/agent/pairings', {
        method: 'POST',
        body: input,
        schema: IssuedAgentTokenSchema,
      });
      setPairings((prev) => [issued.token, ...prev]);
      return issued;
    },
    []
  );

  const revokePairing = useCallback(async (id: string) => {
    await apiClient(`/agent/pairings/${encodeURIComponent(id)}`, { method: 'DELETE' });
    setPairings((prev) => prev.filter((p) => p.id !== id));
  }, []);

  return { pairings, loading, refresh, createPairing, revokePairing };
}

export function useAgentPats() {
  const [tokens, setTokens] = useState<AgentToken[]>([]);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    try {
      const res = await apiClient('/me/tokens', {
        schema: AgentTokenListSchema,
        cache: 'no-store',
      });
      setTokens(res.items);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    apiClient('/me/tokens', {
      schema: AgentTokenListSchema,
      cache: 'no-store',
    })
      .then((res) => {
        if (active) setTokens(res.items);
      })
      .catch(() => {
        // Ignore if unauthenticated
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const createPat = useCallback(
    async (input: { name: string; scopes: string[]; expiresInDays?: number }): Promise<IssuedAgentToken> => {
      const issued = await apiClient('/me/tokens', {
        method: 'POST',
        body: input,
        schema: IssuedAgentTokenSchema,
      });
      setTokens((prev) => [issued.token, ...prev]);
      return issued;
    },
    []
  );

  const revokePat = useCallback(async (id: string) => {
    await apiClient(`/me/tokens/${encodeURIComponent(id)}`, { method: 'DELETE' });
    setTokens((prev) => prev.filter((t) => t.id !== id));
  }, []);

  return { tokens, loading, reload, createPat, revokePat };
}

export function useAgentActivity() {
  const [logs, setLogs] = useState<AgentAuditLog[]>([]);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    try {
      const res = await apiClient('/agent/activity', {
        schema: AgentAuditListSchema,
        cache: 'no-store',
      });
      setLogs(res.items);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    apiClient('/agent/activity', {
      schema: AgentAuditListSchema,
      cache: 'no-store',
    })
      .then((res) => {
        if (active) setLogs(res.items);
      })
      .catch(() => {
        // Ignore if unauthenticated
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return { logs, loading, reload };
}
