/** Test helpers: an in-memory browser (storage, cookies, `@/` imports) for the workspace modules. */

import * as nodeModule from 'node:module';

type Resolve = (specifier: string, context: unknown) => unknown;
/** Missing from the installed `@types/node`. */
const { registerHooks } = nodeModule as unknown as {
  registerHooks: (hooks: {
    resolve: (specifier: string, context: unknown, nextResolve: Resolve) => unknown;
  }) => void;
};

export interface MemoryStorage extends Storage {
  /** While true every write throws, like a full browser storage. */
  full: boolean;
}

export function createMemoryStorage(): MemoryStorage {
  const store = new Map<string, string>();
  return {
    full: false,
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.get(key) ?? null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      if (this.full) throw new DOMException('full', 'QuotaExceededError');
      store.set(key, String(value));
    },
  };
}

export function userCookie(user: Record<string, unknown>): string {
  return `ezcv_user=${encodeURIComponent(JSON.stringify(user))}`;
}

export interface BrowserEnv {
  localStorage: MemoryStorage;
  sessionStorage: MemoryStorage;
  setCookie: (cookie: string) => void;
}

export async function withBrowser(
  cookie: string,
  fn: (env: BrowserEnv) => void | Promise<void>
): Promise<void> {
  const g = globalThis as { window?: unknown; document?: unknown };
  const prev = { window: g.window, document: g.document };
  const localStorage = createMemoryStorage();
  const sessionStorage = createMemoryStorage();
  const doc = { cookie };
  g.window = { localStorage, sessionStorage, dispatchEvent: () => true };
  g.document = doc;
  try {
    await fn({
      localStorage,
      sessionStorage,
      setCookie: (next) => {
        doc.cookie = next;
      },
    });
  } finally {
    for (const key of ['window', 'document'] as const) {
      if (prev[key] === undefined) delete g[key];
      else g[key] = prev[key];
    }
  }
}

/** Lets a test import modules that use the `@/` alias and extensionless relative paths. */
export function registerSourceResolver(): void {
  const srcUrl = new URL('../../../', import.meta.url);
  registerHooks({
    resolve(specifier, context, nextResolve) {
      if (specifier.startsWith('@/')) {
        return nextResolve(new URL(`${specifier.slice(2)}.ts`, srcUrl).href, context);
      }
      if (/^\.\.?\//.test(specifier) && !/\.(?:[cm]?[jt]s|json)$/.test(specifier)) {
        return nextResolve(`${specifier}.ts`, context);
      }
      return nextResolve(specifier, context);
    },
  });
}
