/** For tests that run the real repository: a browser in memory, a stub server and `@/` imports. */

import * as nodeModule from 'node:module';

type Resolve = (specifier: string, context: unknown) => unknown;
/** Missing from the installed `@types/node`. */
const { registerHooks } = nodeModule as unknown as {
  registerHooks: (hooks: {
    resolve: (specifier: string, context: unknown, next: Resolve) => unknown;
  }) => void;
};

/** Before importing a module that uses `@/` or paths without an extension. */
export function resolveSourceImports(): void {
  const src = new URL('../../../', import.meta.url);
  registerHooks({
    resolve(specifier, context, next) {
      if (specifier.startsWith('@/')) return next(new URL(`${specifier.slice(2)}.ts`, src).href, context);
      const isBare = /^\.\.?\//.test(specifier) && !/\.\w+$/.test(specifier);
      return next(isBare ? `${specifier}.ts` : specifier, context);
    },
  });
}

export function memoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear: () => store.clear(),
    getItem: (key) => store.get(key) ?? null,
    key: (index) => [...store.keys()][index] ?? null,
    removeItem: (key) => void store.delete(key),
    setItem: (key, value) => void store.set(key, String(value)),
  };
}

/** Leaves room for `free` more characters. Returns a function that takes the limit away. */
export function limitRoom(storage: Storage, free: number): () => void {
  const setItem = storage.setItem;
  const used = () =>
    Array.from({ length: storage.length }, (_, index) => storage.key(index)!)
      .reduce((sum, key) => sum + key.length + storage.getItem(key)!.length, 0);
  const limit = used() + free;
  storage.setItem = (key, value) => {
    const before = storage.getItem(key);
    const freed = before === null ? 0 : key.length + before.length;
    if (used() - freed + key.length + value.length > limit) throw new Error('QuotaExceededError');
    setItem.call(storage, key, value);
  };
  return () => void (storage.setItem = setItem);
}

/**
 * Lets another tab run in the middle of `action`: right before its `at`-th access to `storage`.
 * Returns whether there were that many.
 */
export function interrupt(storage: Storage, at: number, other: () => void, action: () => void): boolean {
  const { getItem, setItem } = storage;
  let left = at;
  const count = () => {
    if (left-- !== 0) return;
    restore();
    other();
  };
  const restore = () => void Object.assign(storage, { getItem, setItem });
  storage.getItem = (key) => {
    count();
    return getItem.call(storage, key);
  };
  storage.setItem = (key, value) => {
    count();
    setItem.call(storage, key, value);
  };
  try {
    action();
  } finally {
    restore();
  }
  return left < 0;
}

/** Lets the client's pauses between two tries pass at once. */
export function skipRetryPauses(t: { after: (fn: () => void) => void }): void {
  const real = globalThis.setTimeout;
  t.after(() => void (globalThis.setTimeout = real));
  globalThis.setTimeout = ((fn: () => void, ms?: number) =>
    real(fn, ms === 500 || ms === 1500 ? 0 : ms)) as typeof setTimeout;
}

export interface StubBrowser {
  local: Storage;
  /** Of the tab in front: a test may put another tab's here. */
  session: Storage;
  /** `null` signs out. */
  signIn: (user: { id: string; isAnonymous?: boolean; rememberMe?: boolean } | null) => void;
  /** `METHOD /path` of every request so far. */
  requests: string[];
  /** Answers the requests; the default is a network failure. */
  respond: (
    method: string,
    path: string,
    body: Record<string, unknown>,
    idempotencyKey?: string,
  ) => { status: number; body?: unknown; headers?: Record<string, string> };
}

export function stubBrowser(t: { after: (fn: () => void) => void }): StubBrowser {
  const g = globalThis as { window?: unknown; document?: unknown; fetch: typeof fetch };
  const before = { window: g.window, document: g.document, fetch: g.fetch };
  t.after(() => Object.assign(g, before));

  const doc = { cookie: '' };
  const browser: StubBrowser = {
    local: memoryStorage(),
    session: memoryStorage(),
    signIn: (user) => {
      doc.cookie = user ? `ezcv_user=${encodeURIComponent(JSON.stringify({ name: '', email: '', ...user }))}` : '';
    },
    requests: [],
    respond: () => {
      throw new TypeError('Failed to fetch');
    },
  };
  g.document = doc;
  const events = new EventTarget();
  g.window = {
    localStorage: browser.local,
    get sessionStorage() {
      return browser.session;
    },
    addEventListener: events.addEventListener.bind(events),
    removeEventListener: events.removeEventListener.bind(events),
    dispatchEvent: events.dispatchEvent.bind(events),
  };
  g.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const [method, path] = [init?.method ?? 'GET', String(input)];
    browser.requests.push(`${method} ${path}`);
    const key = new Headers(init?.headers).get('Idempotency-Key') ?? undefined;
    const { status, body, headers } = browser.respond(method, path, init?.body ? JSON.parse(String(init.body)) : {}, key);
    return new Response(JSON.stringify(body ?? {}), { status, headers });
  }) as typeof fetch;
  return browser;
}
