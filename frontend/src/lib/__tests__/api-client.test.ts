import assert from 'node:assert/strict';
import test from 'node:test';

import { ApiError, apiClient } from '../api-client.ts';

interface RecordedCall {
  url: string;
  init: RequestInit | undefined;
}

type Responder = (url: string, init: RequestInit | undefined) => Response;

const g = globalThis as unknown as { window?: unknown; fetch: typeof fetch };

async function inBrowser<T>(responder: Responder, fn: (calls: RecordedCall[]) => Promise<T>) {
  const prevWindow = g.window;
  const prevFetch = g.fetch;
  const calls: RecordedCall[] = [];
  g.window = {};
  g.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    calls.push({ url, init });
    return responder(url, init);
  }) as typeof fetch;
  try {
    return await fn(calls);
  } finally {
    g.fetch = prevFetch;
    if (prevWindow === undefined) delete g.window;
    else g.window = prevWindow;
  }
}

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

test('browser requests go same-origin to /api/v1 with cookies and no Authorization header', async () => {
  await inBrowser(
    () => json(200, { ok: true }),
    async (calls) => {
      const data = await apiClient<{ ok: boolean }>('/documents', { method: 'GET' });
      assert.deepEqual(data, { ok: true });
      assert.equal(calls.length, 1);
      assert.equal(calls[0].url, '/api/v1/documents');
      assert.equal(calls[0].init?.credentials, 'include');
      assert.equal(new Headers(calls[0].init?.headers).get('Authorization'), null);
    }
  );
});

test('a 401 with mock mode off throws ApiError instead of falling back to mockData', async () => {
  await inBrowser(
    () => json(401, { code: 'UNAUTHORIZED', message: 'Missing token' }),
    async (calls) => {
      await assert.rejects(
        apiClient('/documents', { mockData: async () => ({ fake: true }) }),
        (err: unknown) => {
          assert.ok(err instanceof ApiError);
          assert.equal(err.status, 401);
          assert.equal(err.code, 'UNAUTHORIZED');
          return true;
        }
      );
      assert.deepEqual(
        calls.map((c) => c.url),
        ['/api/v1/documents', '/api/auth/refresh']
      );
    }
  );
});

test('a refresh 401 INVALID_TOKEN (concurrent tab) retries the original request once', async () => {
  let documentCalls = 0;
  await inBrowser(
    (url) => {
      if (url === '/api/auth/refresh') return json(401, { code: 'INVALID_TOKEN' });
      documentCalls += 1;
      return documentCalls === 1 ? json(401, { code: 'UNAUTHORIZED' }) : json(200, { id: 'd1' });
    },
    async (calls) => {
      const data = await apiClient<{ id: string }>('/documents/d1');
      assert.deepEqual(data, { id: 'd1' });
      assert.deepEqual(
        calls.map((c) => c.url),
        ['/api/v1/documents/d1', '/api/auth/refresh', '/api/v1/documents/d1']
      );
    }
  );
});

test('a refresh 401 SESSION_EXPIRED (dead session) does not retry and throws once', async () => {
  await inBrowser(
    (url) =>
      url === '/api/auth/refresh'
        ? json(401, { code: 'SESSION_EXPIRED' })
        : json(401, { code: 'UNAUTHORIZED' }),
    async (calls) => {
      await assert.rejects(
        apiClient('/documents/d1'),
        (err: unknown) => err instanceof ApiError && err.status === 401
      );
      assert.deepEqual(
        calls.map((c) => c.url),
        ['/api/v1/documents/d1', '/api/auth/refresh']
      );
    }
  );
});

test('a 404 with mock mode off throws ApiError instead of falling back to mockData', async () => {
  await inBrowser(
    () => json(404, { code: 'NOT_FOUND', message: 'gone' }),
    async () => {
      await assert.rejects(
        apiClient('/documents/1', { mockData: async () => ({ fake: true }) }),
        (err: unknown) => err instanceof ApiError && err.status === 404
      );
    }
  );
});

test('an error body traceId is exposed on ApiError', async () => {
  await inBrowser(
    () => json(404, { code: 'NOT_FOUND', message: 'gone', traceId: 'fra1::abc' }),
    async () => {
      await assert.rejects(
        apiClient('/documents/1'),
        (err: unknown) => err instanceof ApiError && err.traceId === 'fra1::abc'
      );
    }
  );
});

test('a 401 refreshes via /api/auth/refresh and retries once', async () => {
  let documentCalls = 0;
  await inBrowser(
    (url) => {
      if (url === '/api/auth/refresh') return json(200, { success: true });
      documentCalls += 1;
      return documentCalls === 1 ? json(401, { code: 'UNAUTHORIZED' }) : json(200, { id: 'd1' });
    },
    async (calls) => {
      const data = await apiClient<{ id: string }>('/documents/d1');
      assert.deepEqual(data, { id: 'd1' });
      assert.deepEqual(
        calls.map((c) => c.url),
        ['/api/v1/documents/d1', '/api/auth/refresh', '/api/v1/documents/d1']
      );
    }
  );
});

test('the refresh outlives the page: its new cookies must arrive even when the person leaves', async () => {
  await inBrowser(
    (url) => (url === '/api/auth/refresh' ? json(200, { success: true }) : json(401, { code: 'UNAUTHORIZED' })),
    async (calls) => {
      await assert.rejects(apiClient('/documents/d1'));
      const refresh = calls.find((c) => c.url === '/api/auth/refresh');
      assert.equal(refresh?.init?.keepalive, true);
    }
  );
});

test('a slow refresh gets longer than the backend takes a used token for', async (t) => {
  const limits: number[] = [];
  const { timeout } = AbortSignal;
  t.mock.method(AbortSignal, 'timeout', (ms: number) => {
    limits.push(ms);
    return timeout.call(AbortSignal, ms);
  });
  await inBrowser(
    (url) => json(url === '/api/auth/refresh' ? 200 : 401, {}),
    () => assert.rejects(apiClient('/documents/d1')),
  );
  assert.ok(limits.includes(30_000), String(limits));
  assert.ok(!limits.includes(10_000));
});

const noSleep = async () => {};

test('a GET returning 503 then 200 resolves with the 200 body after one retry', async () => {
  let n = 0;
  const delays: number[] = [];
  await inBrowser(
    () => {
      n += 1;
      return n === 1 ? json(503, { code: 'UNAVAILABLE' }) : json(200, { ok: true });
    },
    async (calls) => {
      const data = await apiClient<{ ok: boolean }>('/documents', {
        sleep: async (ms) => {
          delays.push(ms);
        },
      });
      assert.deepEqual(data, { ok: true });
      assert.equal(calls.length, 2);
      assert.deepEqual(delays, [500]);
    }
  );
});

test('a GET returning 503 forever stops after the retry budget and throws ApiError', async () => {
  await inBrowser(
    () => json(503, { code: 'UNAVAILABLE', message: 'cold' }),
    async (calls) => {
      await assert.rejects(
        apiClient('/documents', { sleep: noSleep }),
        (err: unknown) => err instanceof ApiError && err.status === 503
      );
      assert.equal(calls.length, 3);
    }
  );
});

test('a POST 503 without Idempotency-Key is not retried', async () => {
  await inBrowser(
    () => json(503, { code: 'UNAVAILABLE' }),
    async (calls) => {
      await assert.rejects(
        apiClient('/documents', { method: 'POST', body: { a: 1 }, sleep: noSleep }),
        (err: unknown) => err instanceof ApiError && err.status === 503
      );
      assert.equal(calls.length, 1);
    }
  );
});

test('a POST 503 with Idempotency-Key is retried with the same key', async () => {
  let n = 0;
  await inBrowser(
    () => {
      n += 1;
      return n === 1 ? json(503, {}) : json(200, { id: 'd1' });
    },
    async (calls) => {
      const data = await apiClient<{ id: string }>('/documents', {
        method: 'POST',
        body: { a: 1 },
        headers: { 'Idempotency-Key': 'k1' },
        sleep: noSleep,
      });
      assert.deepEqual(data, { id: 'd1' });
      assert.equal(calls.length, 2);
      for (const c of calls) {
        assert.equal(new Headers(c.init?.headers).get('Idempotency-Key'), 'k1');
      }
    }
  );
});

test('a network error on GET is retried', async () => {
  let n = 0;
  await inBrowser(
    () => {
      n += 1;
      if (n === 1) throw new TypeError('fetch failed');
      return json(200, { ok: true });
    },
    async (calls) => {
      const data = await apiClient<{ ok: boolean }>('/documents', { sleep: noSleep });
      assert.deepEqual(data, { ok: true });
      assert.equal(calls.length, 2);
    }
  );
});

test('an AbortError is not retried', async () => {
  await inBrowser(
    () => {
      throw new DOMException('aborted', 'AbortError');
    },
    async (calls) => {
      await assert.rejects(
        apiClient('/documents', { sleep: noSleep }),
        (err: unknown) => err instanceof DOMException && err.name === 'AbortError'
      );
      assert.equal(calls.length, 1);
    }
  );
});

test('a 401 is never a retry case', async () => {
  await inBrowser(
    () => json(401, { code: 'UNAUTHORIZED' }),
    async (calls) => {
      await assert.rejects(
        apiClient('/documents', { sleep: noSleep }),
        (err: unknown) => err instanceof ApiError && err.status === 401
      );
      assert.deepEqual(
        calls.map((c) => c.url),
        ['/api/v1/documents', '/api/auth/refresh']
      );
    }
  );
});

/** A 401 from the API, then whatever the refresh route does. */
const expiredSession = (refresh: () => Response) => (url: string) =>
  url === '/api/auth/refresh' ? refresh() : json(401, { code: 'UNAUTHORIZED' });

const rejectsWith = (status: number, code: string) => (err: unknown) =>
  err instanceof ApiError && err.status === status && err.code === code;

const outage: [string, () => Response][] = [
  ['503', () => json(503, { code: 'AUTH_UNAVAILABLE' })],
  ['500', () => json(500, {})],
  ['429', () => json(429, { code: 'RATE_LIMITED' })],
  [
    'a rejected fetch',
    () => {
      throw new TypeError('fetch failed');
    },
  ],
];

for (const [name, refresh] of outage) {
  test(`a 401 whose refresh answers ${name} is "unavailable", not "signed out"`, async () => {
    for (const method of ['GET', 'POST']) {
      await inBrowser(expiredSession(refresh), async (calls) => {
        await assert.rejects(
          apiClient('/documents', { method, sleep: noSleep, headers: { 'Idempotency-Key': 'k' } }),
          rejectsWith(503, 'AUTH_UNAVAILABLE')
        );
        // One request, one refresh: the retry policy neither repeats it nor replays the write.
        assert.deepEqual(
          calls.map((c) => c.url),
          ['/api/v1/documents', '/api/auth/refresh']
        );
      });
    }
  });
}

test('a refused refresh still throws the 401', async () => {
  await inBrowser(expiredSession(() => json(401, { code: 'REFRESH_EXPIRED' })), async () => {
    await assert.rejects(apiClient('/documents'), rejectsWith(401, 'UNAUTHORIZED'));
  });
});

test('calls that expire together share one refresh and its outcome', async () => {
  await inBrowser(expiredSession(() => json(503, {})), async (calls) => {
    const unavailable = rejectsWith(503, 'AUTH_UNAVAILABLE');
    await Promise.all([
      assert.rejects(apiClient('/documents'), unavailable),
      assert.rejects(apiClient('/applications'), unavailable),
    ]);
    assert.equal(calls.filter((c) => c.url === '/api/auth/refresh').length, 1);
  });
});

test('an ApiError keeps what the answer said beside its code', async () => {
  await inBrowser(
    () => json(429, { code: 'AI_PAUSED_TODAY', message: 'Paused', resumesAt: '2026-12-26T17:00:00Z', traceId: 't' }),
    async () => {
      await assert.rejects(apiClient('/ai/review', { method: 'POST', body: {} }), (error: ApiError) => {
        assert.equal(error.code, 'AI_PAUSED_TODAY');
        assert.equal(error.meta.resumesAt, '2026-12-26T17:00:00Z');
        return true;
      });
    }
  );
});
