import assert from 'node:assert/strict';
import test from 'node:test';
import {
  WORKSPACE_KEYS,
  clearAllWorkspaceClientData,
  getWorkspaceScope,
  isGuestOwnedDocument,
  readScopedJson,
  registerWorkspaceCleanupHook,
  setSharedPcMode,
  writeScopedJson,
} from '../storage.ts';

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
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
      store.set(key, String(value));
    },
  };
}

function withMockBrowserEnv(
  cookieValue: string,
  fn: (env: { localStorage: Storage; sessionStorage: Storage }) => void
) {
  const prevWindow = (globalThis as { window?: unknown }).window;
  const prevDocument = (globalThis as { document?: unknown }).document;
  const localStorage = createMemoryStorage();
  const sessionStorage = createMemoryStorage();

  const mockWindow = { localStorage, sessionStorage };
  const mockDoc = { cookie: cookieValue };
  (globalThis as { window: unknown }).window = mockWindow;
  (globalThis as { document: unknown }).document = mockDoc;

  try {
    fn({ localStorage, sessionStorage });
  } finally {
    if (prevWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window: unknown }).window = prevWindow;
    }
    if (prevDocument === undefined) {
      delete (globalThis as { document?: unknown }).document;
    } else {
      (globalThis as { document: unknown }).document = prevDocument;
    }
  }
}

test('isGuestOwnedDocument rejects registered usernames and accepts guest variants', () => {
  assert.equal(isGuestOwnedDocument({ ownerUsername: undefined }), true);
  assert.equal(isGuestOwnedDocument({ ownerUsername: '' }), true);
  assert.equal(isGuestOwnedDocument({ ownerUsername: 'guest' }), true);
  assert.equal(isGuestOwnedDocument({ ownerUsername: 'guest-a1b2c3d4' }), true);

  assert.equal(isGuestOwnedDocument({ ownerUsername: 'nguyendinhhieu47dev-3664' }), false);
  assert.equal(isGuestOwnedDocument({ ownerUsername: 'alex' }), false);
});

test('registered user without rememberMe writes ONLY to sessionStorage under user namespace', () => {
  const cookie = `ezcv_user=${encodeURIComponent(
    JSON.stringify({
      id: 'user-123',
      username: 'alice',
      name: 'Alice',
      email: 'alice@example.com',
      isAnonymous: false,
      rememberMe: false,
    })
  )}`;

  withMockBrowserEnv(cookie, ({ localStorage, sessionStorage }) => {
    const scope = getWorkspaceScope();
    assert.equal(scope.kind, 'user');
    assert.equal(scope.prefix, 'ezcv_user:user-123:');
    assert.equal(scope.storage, sessionStorage);

    writeScopedJson(WORKSPACE_KEYS.documents, [{ id: 'doc-1' }]);
    assert.equal(localStorage.getItem('ezcv_user:user-123:documents_v1'), null);
    assert.equal(localStorage.getItem('ezcv_documents_v1'), null);
    assert.deepEqual(readScopedJson(WORKSPACE_KEYS.documents, []), [{ id: 'doc-1' }]);
  });
});

test('registered user with rememberMe writes to localStorage under user namespace', () => {
  const cookie = `ezcv_user=${encodeURIComponent(
    JSON.stringify({
      id: 'user-456',
      username: 'bob',
      name: 'Bob',
      email: 'bob@example.com',
      isAnonymous: false,
      rememberMe: true,
    })
  )}`;

  withMockBrowserEnv(cookie, ({ localStorage, sessionStorage }) => {
    const scope = getWorkspaceScope();
    assert.equal(scope.kind, 'user');
    assert.equal(scope.prefix, 'ezcv_user:user-456:');
    assert.equal(scope.storage, localStorage);

    writeScopedJson(WORKSPACE_KEYS.documents, [{ id: 'doc-bob' }]);
    assert.equal(sessionStorage.getItem('ezcv_user:user-456:documents_v1'), null);
    assert.notEqual(localStorage.getItem('ezcv_user:user-456:documents_v1'), null);
  });
});

test('guest mode never reads user namespaces and shared-PC mode moves guest cache to sessionStorage', () => {
  withMockBrowserEnv('', ({ localStorage, sessionStorage }) => {
    localStorage.setItem('ezcv_user:user-123:documents_v1', '[{"id":"secret"}]');
    writeScopedJson(WORKSPACE_KEYS.documents, [{ id: 'guest-doc' }]);

    const guestDocs = readScopedJson<Array<{ id: string }>>(WORKSPACE_KEYS.documents, []);
    assert.deepEqual(guestDocs, [{ id: 'guest-doc' }]);
    assert.equal(localStorage.getItem('ezcv_guest:documents_v1') !== null, true);

    setSharedPcMode(true);
    assert.equal(localStorage.getItem('ezcv_guest:documents_v1'), null);
    assert.notEqual(sessionStorage.getItem('ezcv_guest:documents_v1'), null);
    assert.deepEqual(readScopedJson(WORKSPACE_KEYS.documents, []), [{ id: 'guest-doc' }]);
  });
});

test('clearAllWorkspaceClientData wipes user, guest, legacy, and AI keys while preserving UI preferences', () => {
  withMockBrowserEnv('', ({ localStorage, sessionStorage }) => {
    localStorage.setItem('theme', 'dark');
    localStorage.setItem('NEXT_LOCALE', 'vi');
    localStorage.setItem('ezcv_workbench_split_ratio', '50');

    localStorage.setItem('ezcv_user:u1:documents_v1', '[]');
    localStorage.setItem('ezcv_guest:documents_v1', '[]');
    localStorage.setItem('ezcv_documents_v1', '[]');
    localStorage.setItem('ezcv_ai_settings_v1', '{"apiKey":"sk-secret"}');
    localStorage.setItem('ezcv_guest_marker', '{}');
    sessionStorage.setItem('ezcv_user:u1:active_draft_v1', '{}');
    sessionStorage.setItem('ezcv_shared_pc_mode', '1');

    let hookCalled = 0;
    const unregister = registerWorkspaceCleanupHook(() => {
      hookCalled += 1;
    });

    try {
      clearAllWorkspaceClientData();
    } finally {
      unregister();
    }

    assert.equal(hookCalled, 1);
    assert.equal(localStorage.getItem('ezcv_user:u1:documents_v1'), null);
    assert.equal(localStorage.getItem('ezcv_guest:documents_v1'), null);
    assert.equal(localStorage.getItem('ezcv_documents_v1'), null);
    assert.equal(localStorage.getItem('ezcv_ai_settings_v1'), null);
    assert.equal(localStorage.getItem('ezcv_guest_marker'), null);
    assert.equal(sessionStorage.getItem('ezcv_user:u1:active_draft_v1'), null);
    assert.equal(sessionStorage.getItem('ezcv_shared_pc_mode'), null);

    // UI preferences stay intact
    assert.equal(localStorage.getItem('theme'), 'dark');
    assert.equal(localStorage.getItem('NEXT_LOCALE'), 'vi');
    assert.equal(localStorage.getItem('ezcv_workbench_split_ratio'), '50');
  });
});
