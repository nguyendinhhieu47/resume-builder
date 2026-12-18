/**
 * @file agent-activity-poller.ts
 * @description Framework-free poller for `GET /agent/activity?since=`. Replaces the former
 * in-memory SSE stream so it works across stateless serverless instances.
 */

export interface AgentActivity {
  id: string;
  clientName?: string | null;
  toolName: string;
  targetId?: string | null;
  versionId?: string | null;
  status: string;
  createdAt: string;
}

export interface AgentActivityPage {
  items: AgentActivity[];
  nextSince: string;
}

export interface ActivityPollerOptions {
  fetchActivity: (since?: string) => Promise<AgentActivityPage>;
  onEvent: (e: AgentActivity) => void;
  /** Poll interval while the tab is visible and events are flowing. */
  intervalMs?: number;
  /** Poll interval once no event has arrived for `idleAfterMs`. */
  idleIntervalMs?: number;
  idleAfterMs?: number;
  now?: () => number;
  schedule?: (cb: () => void, ms: number) => unknown;
  isVisible?: () => boolean;
  /** Subscribes to tab visibility changes; returns an unsubscribe function. */
  subscribeVisibility?: (cb: () => void) => () => void;
}

export const ACTIVITY_POLL_INTERVAL_MS = 5000;
export const ACTIVITY_IDLE_INTERVAL_MS = 30000;
export const ACTIVITY_IDLE_AFTER_MS = 120000;

const DOCUMENT_WRITE_TOOLS = new Set([
  'update_document_content',
  'patch_document_content',
  'update_document_design',
  'restore_version',
]);

export interface DocumentUpdatedEvent {
  type: 'document.updated';
  documentId: string;
  versionId?: string;
  source: 'mcp';
  clientName?: string;
  toolName: string;
  updatedAt: string;
  timestamp: string;
}

/** Maps a successful MCP document write to the event shape UI subscribers already consume. */
export function activityToEvent(entry: AgentActivity): DocumentUpdatedEvent | null {
  if (entry.status !== 'ok' || !entry.targetId || !DOCUMENT_WRITE_TOOLS.has(entry.toolName)) {
    return null;
  }
  return {
    type: 'document.updated',
    documentId: entry.targetId,
    versionId: entry.versionId ?? undefined,
    source: 'mcp',
    clientName: entry.clientName ?? undefined,
    toolName: entry.toolName,
    updatedAt: entry.createdAt,
    timestamp: entry.createdAt,
  };
}

export function createActivityPoller(opts: ActivityPollerOptions): { start(): void; stop(): void } {
  const intervalMs = opts.intervalMs ?? ACTIVITY_POLL_INTERVAL_MS;
  const idleIntervalMs = opts.idleIntervalMs ?? ACTIVITY_IDLE_INTERVAL_MS;
  const idleAfterMs = opts.idleAfterMs ?? ACTIVITY_IDLE_AFTER_MS;
  const now = opts.now ?? Date.now;
  const schedule = opts.schedule ?? ((cb: () => void, ms: number) => setTimeout(cb, ms));
  const isVisible =
    opts.isVisible ?? (() => typeof document === 'undefined' || document.visibilityState !== 'hidden');
  const subscribeVisibility =
    opts.subscribeVisibility ??
    ((cb: () => void) => {
      if (typeof document === 'undefined') return () => {};
      document.addEventListener('visibilitychange', cb);
      return () => document.removeEventListener('visibilitychange', cb);
    });

  let running = false;
  let generation = 0;
  let inFlight = false;
  let since: string | undefined;
  let lastEventAt = 0;
  let unsubscribe: (() => void) | null = null;
  let failing = false;

  const scheduleNext = () => {
    if (!running) return;
    const gen = generation;
    const idle = now() - lastEventAt >= idleAfterMs;
    const delay = failing || idle ? idleIntervalMs : intervalMs;
    schedule(() => {
      if (gen === generation) void tick();
    }, delay);
  };

  const tick = async () => {
    if (!running || inFlight) return;
    if (!isVisible()) return; // Paused; the visibility listener restarts polling.
    inFlight = true;
    try {
      const page = await opts.fetchActivity(since);
      failing = false;
      since = page.nextSince;
      if (page.items.length > 0) lastEventAt = now();
      for (const item of page.items) opts.onEvent(item);
    } catch {
      // Persistent failure: keep the cursor and back off to the idle interval until a success.
      failing = true;
    } finally {
      inFlight = false;
    }
    scheduleNext();
  };

  const handleVisibility = () => {
    if (!running) return;
    generation += 1; // Invalidate any pending timer.
    if (isVisible()) {
      lastEventAt = now();
      void tick();
    }
  };

  return {
    start() {
      if (running) return;
      running = true;
      generation += 1;
      lastEventAt = now();
      unsubscribe = subscribeVisibility(handleVisibility);
      void tick();
    },
    stop() {
      running = false;
      generation += 1;
      unsubscribe?.();
      unsubscribe = null;
    },
  };
}
