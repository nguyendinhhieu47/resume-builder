import assert from 'node:assert/strict';
import test from 'node:test';
import { isSharedPcMode, setSharedPcMode } from '../storage.ts';
import { withBrowser, type MemoryStorage } from './browser-env.ts';

const G = 'ezcv_guest:';
const T1 = '2026-12-01T00:00:00.000Z';
const T2 = '2026-12-02T00:00:00.000Z';

/** Without the ids of whose work it is, which are random. */
function dump(storage: Storage): Record<string, string> {
  const out: Record<string, string> = {};
  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i)!;
    if (key === 'ezcv_work_id_v1' || key === 'ezcv_tab_work_id') continue;
    out[key] = storage.getItem(key)!;
  }
  return out;
}

const GUEST_DATA: Record<string, string> = {
  [`${G}documents_v1`]: JSON.stringify([{ id: 'a', title: 'CV', updatedAt: T1 }]),
  [`${G}active_draft_v1`]: JSON.stringify({ id: 'a', draftSavedAt: T1 }),
  [`${G}document_versions_v1:a`]: JSON.stringify([{ id: 'v1', createdAt: T1 }]),
  [`${G}document_target_jd_v1:a`]: 'Kế toán "tổng hợp"',
};

function fill(storage: Storage, data: Record<string, string>) {
  for (const [key, value] of Object.entries(data)) storage.setItem(key, value);
}

/** Lets `count` writes through, then behaves like a full storage. */
function failAfter(storage: MemoryStorage, count: number) {
  const real = storage.setItem.bind(storage);
  let left = count;
  storage.setItem = (key, value) => {
    if (left <= 0) throw new DOMException('full', 'QuotaExceededError');
    left -= 1;
    real(key, value);
  };
}

test('turning shared mode off after on restores every guest key', async () => {
  await withBrowser('', ({ localStorage, sessionStorage }) => {
    fill(localStorage, { ...GUEST_DATA, theme: 'dark', 'ezcv_user:u1:documents_v1': '[]' });
    const before = dump(localStorage);

    assert.equal(setSharedPcMode(true), true);
    assert.equal(isSharedPcMode(), true);
    assert.deepEqual(dump(localStorage), { theme: 'dark', 'ezcv_user:u1:documents_v1': '[]' });

    assert.equal(setSharedPcMode(false), true);
    assert.equal(isSharedPcMode(), false);
    assert.deepEqual(dump(localStorage), before);
    assert.deepEqual(dump(sessionStorage), {});
  });
});

test('CVs made while shared mode was on are kept when it is turned off', async () => {
  await withBrowser('', ({ localStorage, sessionStorage }) => {
    setSharedPcMode(true);
    fill(sessionStorage, GUEST_DATA);
    assert.equal(setSharedPcMode(false), true);
    assert.deepEqual(dump(localStorage), GUEST_DATA);
  });
});

test('a failed write loses nothing and leaves the mode as it was, in both directions', async () => {
  for (let writes = 0; writes < Object.keys(GUEST_DATA).length; writes++) {
    await withBrowser('', ({ localStorage, sessionStorage }) => {
      fill(localStorage, { ...GUEST_DATA, ezcv_documents_v1: '[{"id":"legacy"}]' });
      const before = dump(localStorage);
      failAfter(sessionStorage, writes);
      assert.equal(setSharedPcMode(true), false);
      assert.equal(isSharedPcMode(), false);
      assert.deepEqual(dump(localStorage), before);
      assert.deepEqual(dump(sessionStorage), {});
    });
    await withBrowser('', ({ localStorage, sessionStorage }) => {
      fill(localStorage, GUEST_DATA);
      setSharedPcMode(true);
      const before = dump(sessionStorage);
      failAfter(localStorage, writes);
      assert.equal(setSharedPcMode(false), false);
      assert.equal(isSharedPcMode(), true);
      assert.deepEqual(dump(sessionStorage), before);
      assert.deepEqual(dump(localStorage), {});
    });
  }
});

test('when only the mode flag cannot be stored, nothing moves', async () => {
  await withBrowser('', ({ localStorage, sessionStorage }) => {
    fill(localStorage, GUEST_DATA);
    failAfter(sessionStorage, Object.keys(GUEST_DATA).length);
    assert.equal(setSharedPcMode(true), false);
    assert.deepEqual(dump(localStorage), GUEST_DATA);
    assert.deepEqual(dump(sessionStorage), {});
  });
});

test('a failed write puts back what the other side already had', async () => {
  await withBrowser('', ({ localStorage, sessionStorage }) => {
    setSharedPcMode(true);
    fill(sessionStorage, GUEST_DATA);
    const other = { [`${G}documents_v1`]: JSON.stringify([{ id: 'b', updatedAt: T1 }]) };
    fill(localStorage, other);
    const real = localStorage.setItem.bind(localStorage);
    localStorage.setItem = (key, value) => {
      if (key.includes('target_jd')) throw new Error('full');
      real(key, value);
    };
    assert.equal(setSharedPcMode(false), false);
    assert.deepEqual(dump(localStorage), other);
  });
});

test('the same list on both sides is merged by id and the newest entry wins', async () => {
  for (const enable of [false, true]) {
    await withBrowser('', ({ localStorage, sessionStorage }) => {
      const key = `${G}documents_v1`;
      if (!enable) setSharedPcMode(true);
      const [active, other] = enable ? [localStorage, sessionStorage] : [sessionStorage, localStorage];
      active.setItem(key, JSON.stringify([
        { id: 'a', title: 'newer here', updatedAt: T2 },
        { id: 'b', title: 'older here', updatedAt: T1 },
        { id: 'c', updatedAt: T1 },
      ]));
      other.setItem(key, JSON.stringify([
        { id: 'a', title: 'older there', updatedAt: T1 },
        { id: 'b', title: 'newer there', updatedAt: T2 },
        { id: 'd', updatedAt: T1 },
      ]));
      assert.equal(setSharedPcMode(enable), true);
      const merged = JSON.parse(other.getItem(key)!) as Array<{ id: string; title?: string }>;
      assert.deepEqual(merged.map((d) => [d.id, d.title]), [
        ['a', 'newer here'],
        ['b', 'newer there'],
        ['c', undefined],
        ['d', undefined],
      ]);
      assert.equal(active.getItem(key), null);
    });
  }
});

const doc = (name: string, updatedAt: string, over: object = {}) => ({
  id: 'a',
  title: 'CV',
  content: { personalInfo: { fullName: name } },
  updatedAt,
  ...over,
});

test('two different copies of one CV: one is used, the other is kept beside it', async () => {
  const key = `${G}documents_v1`;
  await withBrowser('', ({ localStorage, sessionStorage }) => {
    setSharedPcMode(true);
    const only = { id: 'only', updatedAt: T1 };
    sessionStorage.setItem(key, JSON.stringify([doc('older', T1), only]));
    localStorage.setItem(key, JSON.stringify([doc('newer', T2)]));
    assert.equal(setSharedPcMode(false), true);
    assert.deepEqual(JSON.parse(localStorage.getItem(key)!), [doc('newer', T2), only]);
    assert.deepEqual(JSON.parse(localStorage.getItem(`${key}#kept`)!), [doc('older', T1)]);
  });
});

test('of two copies the one with an unsent edit is used, even when it looks older', async () => {
  const key = `${G}documents_v1`;
  const unsent = doc('unsent', T1, { localEdit: { serverUpdatedAt: null } });
  for (const [active, other] of [
    [unsent, doc('server', T2)],
    [doc('server', T2), unsent],
  ]) {
    await withBrowser('', ({ localStorage, sessionStorage }) => {
      setSharedPcMode(true);
      sessionStorage.setItem(key, JSON.stringify([active]));
      localStorage.setItem(key, JSON.stringify([other]));
      assert.equal(setSharedPcMode(false), true);
      assert.deepEqual(JSON.parse(localStorage.getItem(key)!), [unsent]);
      assert.deepEqual(JSON.parse(localStorage.getItem(`${key}#kept`)!), [doc('server', T2)]);
    });
  }
});

test('copies of one CV that differ only in counters and dates leave no extra copy', async () => {
  const key = `${G}documents_v1`;
  await withBrowser('', ({ localStorage, sessionStorage }) => {
    setSharedPcMode(true);
    sessionStorage.setItem(key, JSON.stringify([doc('same', T1, { viewCount: 1 })]));
    localStorage.setItem(key, JSON.stringify([doc('same', T2, { viewCount: 2 })]));
    setSharedPcMode(false);
    assert.deepEqual(Object.keys(dump(localStorage)), [key]);
  });
});

test('versions of one CV on both sides are joined, newest first', async () => {
  await withBrowser('', ({ localStorage, sessionStorage }) => {
    const key = `${G}document_versions_v1:a`;
    setSharedPcMode(true);
    sessionStorage.setItem(key, JSON.stringify([{ id: 'v1', createdAt: T1 }]));
    localStorage.setItem(key, JSON.stringify([{ id: 'v2', createdAt: T2 }]));
    setSharedPcMode(false);
    const ids = (JSON.parse(localStorage.getItem(key)!) as Array<{ id: string }>).map((v) => v.id);
    assert.deepEqual(ids, ['v2', 'v1']);
  });
});

test('chats are joined per CV', async () => {
  await withBrowser('', ({ localStorage, sessionStorage }) => {
    const key = `${G}ai_chat_history_v1`;
    setSharedPcMode(true);
    sessionStorage.setItem(key, JSON.stringify({ a: [{ id: 'm2' }], b: [{ id: 'm3' }] }));
    localStorage.setItem(key, JSON.stringify({ a: [{ id: 'm1' }], c: [{ id: 'm4' }] }));
    setSharedPcMode(false);
    assert.deepEqual(JSON.parse(localStorage.getItem(key)!), {
      a: [{ id: 'm1' }, { id: 'm2' }],
      b: [{ id: 'm3' }],
      c: [{ id: 'm4' }],
    });
  });
});

test('values that cannot be merged: one is used, the other is kept beside it', async () => {
  const jd = `${G}document_target_jd_v1:a`;
  const draft = `${G}active_draft_v1`;
  await withBrowser('', ({ localStorage, sessionStorage }) => {
    setSharedPcMode(true);
    fill(sessionStorage, { [jd]: 'in use', [draft]: JSON.stringify({ id: 'a', draftSavedAt: T1 }) });
    const newer = JSON.stringify({ id: 'b', draftSavedAt: T2 });
    fill(localStorage, { [jd]: 'other tab', [draft]: newer });
    assert.equal(setSharedPcMode(false), true);
    // Text: the side the person was working in. Drafts: the one saved last.
    assert.equal(localStorage.getItem(jd), 'in use');
    assert.equal(localStorage.getItem(`${jd}#kept`), 'other tab');
    assert.equal(localStorage.getItem(draft), newer);
    assert.equal(localStorage.getItem(`${draft}#kept`), JSON.stringify({ id: 'a', draftSavedAt: T1 }));

    // A second clash does not push out what the first one kept.
    setSharedPcMode(true);
    localStorage.setItem(jd, 'third text');
    setSharedPcMode(false);
    assert.equal(localStorage.getItem(`${jd}#kept`), 'other tab');
    assert.equal(localStorage.getItem(`${jd}#kept2`), 'third text');
  });
});

test('equal values on both sides leave no extra copy', async () => {
  await withBrowser('', ({ localStorage, sessionStorage }) => {
    setSharedPcMode(true);
    fill(sessionStorage, GUEST_DATA);
    fill(localStorage, GUEST_DATA);
    setSharedPcMode(false);
    assert.deepEqual(dump(localStorage), GUEST_DATA);
  });
});

test('asking for the mode that is already on changes nothing', async () => {
  await withBrowser('', ({ localStorage, sessionStorage }) => {
    setSharedPcMode(true);
    fill(localStorage, GUEST_DATA);
    assert.equal(setSharedPcMode(true), true);
    assert.deepEqual(dump(localStorage), GUEST_DATA);
    assert.deepEqual(Object.keys(dump(sessionStorage)), ['ezcv_shared_pc_mode']);
  });
});

test('when even putting back fails, the other value is still there', async () => {
  await withBrowser('', ({ localStorage, sessionStorage }) => {
    const key = `${G}document_target_jd_v1:a`;
    setSharedPcMode(true);
    sessionStorage.setItem(key, 'in use');
    localStorage.setItem(key, 'other tab');
    failAfter(localStorage, 2);
    sessionStorage.removeItem = () => {
      throw new Error('blocked');
    };
    assert.equal(setSharedPcMode(false), false);
    assert.equal(sessionStorage.getItem(key), 'in use');
    assert.ok(Object.values(dump(localStorage)).includes('other tab'));
  });
});
