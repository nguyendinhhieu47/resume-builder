/**
 * @file sse-client.ts
 * @description Server-Sent Events (SSE) client with exponential backoff reconnection.
 *
 * This module provides a robust SSE client for receiving real-time data streams
 * from the backend (e.g., ATS analysis progress, CV compilation status).
 *
 * Features:
 * - Exponential backoff reconnection strategy
 * - Mock event simulation via `NEXT_PUBLIC_USE_MOCK` flag
 * - Type-safe event handling with generic message types
 * - Automatic connection lifecycle management
 *
 * Usage:
 * ```ts
 * import { createSSEConnection } from '@/lib/sse-client';
 *
 * const connection = createSSEConnection<AtsProgressEvent>('/ats/stream/123', {
 *   onMessage: (data) => console.log('Progress:', data.percentage),
 *   onError: (error) => console.error('SSE error:', error),
 *   mockEvents: () => generateMockAtsEvents(),
 * });
 *
 * // Cleanup on component unmount
 * return () => connection.close();
 * ```
 *
 * @see src/lib/api-client.ts for standard request/response API calls
 */

'use client';

/** Whether UI-First mock mode is enabled. */
const USE_MOCK = process.env.NEXT_PUBLIC_USE_MOCK === 'true';

/** SSE endpoint base URL. */
const SSE_BASE_URL = process.env.NEXT_PUBLIC_SSE_URL || 'http://localhost:8080/api/v1/events';

/**
 * Configuration options for creating an SSE connection.
 *
 * @template T - The expected event data type
 */
interface SSEOptions<T> {
  /** Callback invoked for each received message after JSON parsing. */
  onMessage: (data: T) => void;
  /** Callback invoked when the connection encounters an error. */
  onError?: (error: Event) => void;
  /** Callback invoked when the connection is established. */
  onOpen?: () => void;
  /** Callback invoked when the connection is permanently closed. */
  onClose?: () => void;
  /** Maximum number of reconnection attempts before giving up. Defaults to 10. */
  maxRetries?: number;
  /** Initial retry delay in milliseconds for exponential backoff. Defaults to 1000ms. */
  initialRetryMs?: number;
  /** Mock event generator for UI-First development. */
  mockEvents?: () => AsyncIterable<T>;
}

/**
 * SSE connection handle providing lifecycle control.
 */
interface SSEConnection {
  /** Gracefully close the SSE connection and stop all reconnection attempts. */
  close: () => void;
}

/**
 * Creates a managed Server-Sent Events connection with automatic reconnection.
 *
 * The connection uses exponential backoff with jitter for reconnection,
 * preventing thundering herd problems when the backend restarts.
 *
 * When `NEXT_PUBLIC_USE_MOCK=true` and `mockEvents` is provided, this function
 * simulates the SSE stream using the mock event generator instead of connecting
 * to the actual server.
 *
 * @template T - The expected event data type
 * @param endpoint - SSE endpoint path (relative to SSE_BASE_URL)
 * @param options - Connection configuration and event handlers
 * @returns SSEConnection handle for lifecycle management
 */
export function createSSEConnection<T>(
  endpoint: string,
  options: SSEOptions<T>
): SSEConnection {
  const {
    onMessage,
    onError,
    onOpen,
    onClose,
    maxRetries = 10,
    initialRetryMs = 1000,
    mockEvents,
  } = options;

  let isClosed = false;
  let retryCount = 0;
  let eventSource: EventSource | null = null;
  let retryTimeout: ReturnType<typeof setTimeout> | null = null;

  /**
   * Calculates the next retry delay using exponential backoff with jitter.
   * Formula: min(initialRetry * 2^retryCount + random jitter, 30 seconds)
   */
  function getRetryDelay(): number {
    const exponentialDelay = initialRetryMs * Math.pow(2, retryCount);
    const jitter = Math.random() * 1000;
    return Math.min(exponentialDelay + jitter, 30000);
  }

  /**
   * Establishes the SSE connection and attaches event listeners.
   * Handles reconnection on failure with exponential backoff.
   */
  function connect(): void {
    if (isClosed) return;

    eventSource = new EventSource(`${SSE_BASE_URL}${endpoint}`, {
      withCredentials: true,
    });

    eventSource.onopen = () => {
      retryCount = 0;
      onOpen?.();
    };

    eventSource.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data) as T;
        onMessage(data);
      } catch {
        console.error('[SSE] Failed to parse event data:', event.data);
      }
    };

    eventSource.onerror = (error) => {
      onError?.(error);
      eventSource?.close();

      if (!isClosed && retryCount < maxRetries) {
        const delay = getRetryDelay();
        retryCount++;
        console.warn(`[SSE] Reconnecting in ${delay}ms (attempt ${retryCount}/${maxRetries})`);
        retryTimeout = setTimeout(connect, delay);
      } else if (retryCount >= maxRetries) {
        console.error('[SSE] Max retries reached. Connection abandoned.');
        onClose?.();
      }
    };
  }

  /**
   * Starts mock event simulation for UI-First development.
   * Iterates through the mock event generator and delivers events
   * to the onMessage callback.
   */
  async function startMockStream(): Promise<void> {
    if (!mockEvents) return;

    onOpen?.();

    try {
      for await (const event of mockEvents()) {
        if (isClosed) break;
        onMessage(event);
      }
    } catch (error) {
      console.error('[SSE Mock] Error in mock event stream:', error);
    } finally {
      onClose?.();
    }
  }

  /* ---------- Initialize Connection ---------- */
  if (USE_MOCK && mockEvents) {
    startMockStream();
  } else {
    connect();
  }

  /* ---------- Return Connection Handle ---------- */
  return {
    close() {
      isClosed = true;
      if (retryTimeout) clearTimeout(retryTimeout);
      eventSource?.close();
      onClose?.();
    },
  };
}
