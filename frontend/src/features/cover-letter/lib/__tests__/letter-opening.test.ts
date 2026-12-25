/** Letters opened and saved with the real modules, against a stub server. */

import assert from 'node:assert/strict';
import test, { beforeEach, type TestContext } from 'node:test';

import { resolveSourceImports, skipRetryPauses, stubBrowser } from '../../../../lib/workspace/__tests__/stub-browser.ts';
import { offline, stubServer } from '../../../../lib/workspace/__tests__/stub-server.ts';

resolveSourceImports();
const { findLetter, findNewLetter, startLetter } = await import('../letter-opening.ts');
const { leaveLetter, keepDraft } = await import('../letter-session.ts');
const { readLetterDraft, readNewLetterDrafts } = await import('../letter-draft-store.ts');
const { releaseLetter } = await import('../letter-lock.ts');
const { continueAsGuest } = await import('../../../../lib/auth/ended-session.ts');
const { clearAllWorkspaceClientData } = await import('../../../../lib/workspace/storage.ts');
const { createWorkOwner } = await import('../../../../lib/workspace/work-owner.ts');
const { noteGuestChoice, settleGuestWork } = await import('../../../../lib/workspace/guest-handover.ts');
const { isOnlyOnPage, isTextKept } = await import('../letter-session.ts');
const repo = await import('../../../../lib/workspace-store.ts');
const { watchTabOnlyWork } = await import('../../../../lib/workspace/tab-only.ts');

type Session = ReturnType<typeof startLetter>;

const ANN = { id: 'ann', rememberMe: true };
const wait = (ms = 30) => new Promise((resolve) => setTimeout(resolve, ms));
const open: Session[] = [];

beforeEach(() => {
  continueAsGuest();
  clearAllWorkspaceClientData();
});

async function setUp(t: TestContext, user = ANN) {
  skipRetryPauses(t);
  const browser = stubBrowser(t);
  const server = stubServer(browser);
  server.signIn(user);
  t.after(() => open.splice(0).forEach((session) => session.saver.stop()));

  /** One tab's editor, as the hook wires it. */
  function show(found: { letter: Parameters<typeof startLetter>[0]; options: Parameters<typeof startLetter>[1] }) {
    const page = {
      states: [] as string[],
      problems: [] as string[],
      isTrashed: false,
      unsent: found.options.unsent ?? null,
      session: null as unknown as Session,
      text: () => page.session.letter.content.greeting,
      type(greeting: string) {
        const now = page.session;
        now.letter = {
          ...now.letter,
          updatedAt: new Date().toISOString(),
          content: { ...now.letter.content, greeting },
        };
        keepDraft(now);
        now.saver.edit(now.letter);
      },
      leave() {
        page.session.isOpen = false;
        page.session.saver.flush();
        leaveLetter(page.session);
      },
    };
    const start = (letter: typeof found.letter, options: typeof found.options) => {
      page.unsent = options.unsent ?? null;
      page.isTrashed = Boolean(options.isTrashed);
      page.session = startLetter(
        letter,
        options,
        {
          showState: (state) => page.states.push(state),
          showSavedAs: () => {},
          showTrashed: (isTrashed) => (page.isTrashed = isTrashed),
          reopen: (next, nextOptions) => {
            page.session.isOpen = false;
            start(next, nextOptions);
          },
          tellProblem: (_session, problem) => page.problems.push(problem),
          clearProblem: () => {},
        },
        { delayMs: 0, localRetryMs: 5 },
      );
      open.push(page.session);
    };
    start(found.letter, found.options);
    return page;
  }
  const openDoc = async (id: string) => {
    const found = await findLetter(id, () => true);
    assert.equal(found?.phase, 'found');
    return show(found as Extract<typeof found, { phase: 'found' }>);
  };
  const openNew = async () => show(await findNewLetter('Thư'));
  const page = await openNew();
  page.type('đầu tiên');
  await wait();
  const id = page.session.documentId!;
  assert.ok(id);
  const greeting = () => (server.docs.get(id)!.content as { greeting?: string }).greeting;
  const changeElsewhere = (text: string) => {
    const doc = server.docs.get(id)!;
    const updatedAt = new Date(Date.parse(doc.updatedAt) + 5000).toISOString();
    server.docs.set(id, { ...doc, content: { ...doc.content, greeting: text } as never, updatedAt });
  };
  return { browser, server, page, id, openDoc, openNew, greeting, changeElsewhere };
}
const scope = () => createWorkOwner().scope();

test('a letter changed elsewhere is not overwritten: it reopens, and the text here is offered', async (t) => {
  const { page, greeting, changeElsewhere } = await setUp(t);
  page.type('hai');
  await wait();
  assert.equal(greeting(), 'hai');
  changeElsewhere('điện thoại');
  page.type('laptop');
  await wait();
  assert.equal(greeting(), 'điện thoại');
  assert.equal(page.text(), 'điện thoại');
  assert.equal(page.unsent?.draft.content.greeting, 'laptop');
  page.type('điện thoại, sửa tiếp');
  await wait();
  assert.equal(greeting(), 'điện thoại, sửa tiếp');
  assert.equal(page.states.at(-1), 'saved');
});

test('what was typed while the refused save was on its way is in the offered text', async (t) => {
  const { server, page, changeElsewhere } = await setUp(t);
  changeElsewhere('điện thoại');
  page.type('laptop');
  server.before = (method) => {
    if (method === 'PATCH') {
      server.before = null;
      page.type('laptop, viết thêm');
    }
  };
  await wait();
  assert.equal(page.unsent?.draft.content.greeting, 'laptop, viết thêm');
});

test('a save whose answer was lost is not somebody else\'s change', async (t) => {
  const { server, page, greeting, openDoc, id } = await setUp(t);
  server.loseAnswer = (method) => method === 'PATCH';
  page.type('hai');
  await wait(3);
  page.type('ba');
  server.loseAnswer = null;
  await wait();
  assert.deepEqual([greeting(), page.unsent, page.states.at(-1)], ['ba', null, 'saved']);

  // The same with the page gone before the answer.
  server.loseAnswer = (method) => method === 'PATCH';
  page.type('bốn');
  await wait(3);
  page.session.letter = { ...page.session.letter, content: { ...page.session.letter.content, greeting: 'năm' } };
  keepDraft(page.session);
  page.session.saver.stop();
  server.loseAnswer = null;
  const again = await openDoc(id);
  assert.deepEqual([again.text(), again.unsent], ['năm', null]);
  await wait();
  assert.equal(greeting(), 'năm');
});

test('a letter that is opened again while its last save is under way goes on with the newest text', async (t) => {
  const { page, greeting, openDoc, id } = await setUp(t);
  page.type('hai');
  await wait(1);
  page.type('ba');
  page.leave();
  const again = await openDoc(id);
  assert.deepEqual([again.text(), again.unsent], ['ba', null]);
  again.type('bốn');
  await wait();
  assert.deepEqual([greeting(), again.text(), again.unsent], ['bốn', 'bốn', null]);
});

test('a save that reached only this device says so, and is sent when the server is back', async (t) => {
  const { server, page, greeting, id } = await setUp(t);
  server.before = offline;
  page.type('ngoại tuyến');
  await wait(3);
  assert.equal(page.states.at(-1), 'local');
  assert.equal(readLetterDraft(scope(), id)?.pending, true);
  server.before = null;
  await wait();
  assert.deepEqual([page.states.at(-1), greeting()], ['saved', 'ngoại tuyến']);
});

test('a letter opened from the copy here after a failed read also checks its version', async (t) => {
  const { server, page, id, openDoc, greeting, changeElsewhere } = await setUp(t);
  page.leave();
  server.before = offline;
  const again = await openDoc(id);
  assert.equal(again.text(), 'đầu tiên');
  server.before = null;
  changeElsewhere('điện thoại');
  again.type('laptop');
  await wait();
  assert.equal(greeting(), 'điện thoại');
  assert.equal(again.unsent?.draft.content.greeting, 'laptop');
});

test('with a full storage the offered text survives editing the other version', async (t) => {
  const { browser, page, id, openDoc, greeting, changeElsewhere } = await setUp(t);
  page.leave();
  changeElsewhere('điện thoại');
  const setItem = browser.local.setItem.bind(browser.local);
  let isFull = true;
  page.type('laptop');
  // The draft has its place already; there is none for one more copy.
  browser.local.setItem = (key: string, value: string) => {
    if (isFull && key.includes('unsent')) throw new Error('QuotaExceededError');
    setItem(key, value);
  };
  page.session.saver.stop();
  const again = await openDoc(id);
  assert.equal(again.unsent?.draft.content.greeting, 'laptop');
  again.type('điện thoại, sửa');
  await wait();
  assert.equal(greeting(), 'điện thoại, sửa');
  assert.equal(readLetterDraft(scope(), id)?.content.greeting, 'laptop');
  again.leave();
  const third = await openDoc(id);
  assert.deepEqual([third.text(), third.unsent?.draft.content.greeting], ['điện thoại, sửa', 'laptop']);
  isFull = false;
  third.type('điện thoại, sửa nữa');
  assert.ok(third.unsent?.id);
  await wait();
  assert.equal(readLetterDraft(scope(), id)?.content.greeting, 'điện thoại, sửa nữa');
  assert.equal((await openDoc(id)).unsent?.draft.content.greeting, 'laptop');
});

test('a text that was chosen is not offered again, also after more editing and a reload', async (t) => {
  const { server, page, id, openDoc, changeElsewhere } = await setUp(t);
  changeElsewhere('điện thoại');
  page.type('laptop');
  await wait();
  const chosen = page.unsent!;
  server.before = offline;
  page.session.chosenUnsentId = chosen.id;
  page.type('laptop, sửa thêm');
  await wait(3);
  page.session.saver.stop();
  const reloaded = await openDoc(id);
  assert.deepEqual([reloaded.text(), reloaded.unsent], ['laptop, sửa thêm', null]);
  server.before = null;
  await wait();
  assert.equal(reloaded.states.at(-1), 'saved');
  assert.equal((await openDoc(id)).unsent, null);
});

test('two new letters in two tabs keep their own text', async (t) => {
  const { server, openNew } = await setUp(t);
  const refuse = (method: string) => (method === 'POST' ? { status: 403 } : undefined);
  server.before = refuse;
  const [first, second] = [await openNew(), await openNew()];
  assert.notEqual(first.session.letter.id, second.session.letter.id);
  first.type('thư một');
  second.type('thư hai');
  await wait();
  const texts = () => readNewLetterDrafts(scope()).map((draft) => draft.content.greeting).sort();
  assert.deepEqual(texts(), ['thư hai', 'thư một']);
  assert.notEqual((await openNew()).text(), 'thư một');

  // One tab is closed: its letter comes back at the next visit.
  first.session.saver.stop();
  releaseLetter(first.session.letter.id);
  await wait();
  server.before = null;
  const again = await openNew();
  assert.equal(again.text(), 'thư một');
  await wait();
  assert.deepEqual(texts(), ['thư hai']);
});

test('a CV\'s id leads to the CV editor, and is never opened as a letter', async (t) => {
  const { browser, server } = await setUp(t);
  server.signIn({ id: 'guest-0', isAnonymous: true });
  const cv = await repo.createWorkspaceDocument({
    docType: 'resume',
    title: 'CV',
    content: { personalInfo: { fullName: 'An' } } as never,
  });
  assert.deepEqual(await findLetter(cv.id, () => true), { phase: 'cv' });
  // Out of reach, this browser's copy says the same.
  browser.respond = () => offline();
  assert.deepEqual(await findLetter(cv.id, () => true), { phase: 'cv' });
});

test('a letter opens whatever its content is, and opening it sends nothing', async (t) => {
  const { server, browser, id, page, openDoc } = await setUp(t);
  page.leave();
  await wait();
  const doc = server.docs.get(id)!;
  for (const content of [{}, { sender: null, paragraphs: null }, { sender: { email: 'an@' }, paragraphs: ['a', 5], greeting: null }]) {
    server.docs.set(id, { ...doc, content: content as never });
    const before = browser.requests.length;
    const again = await openDoc(id);
    const { sender, recipient, paragraphs } = again.session.letter.content;
    assert.deepEqual([sender.fullName, recipient.company, Array.isArray(paragraphs)], ['', '', true]);
    assert.equal(sender.email, (content.sender as { email?: string } | null)?.email ?? '');
    assert.notEqual(sender.fullName, 'Nguyễn Văn A');
    again.leave();
    await wait();
    assert.deepEqual(browser.requests.slice(before).filter((request) => !request.startsWith('GET ')), []);
  }
});

test('after a reload with the session over, a letter still waits for its author', async (t) => {
  const { browser, server, page, id, openDoc, openNew, greeting } = await setUp(t);
  page.leave();
  await wait();
  // The page is loaded again, with nobody signed in and no word of leaving.
  server.signIn(null);
  const requests = browser.requests.length;
  const again = await openDoc(id);
  assert.equal(again.text(), 'đầu tiên');
  again.type('gõ sau');
  const added = await openNew();
  added.type('thư mới');
  await wait();
  assert.deepEqual([again.problems, added.problems], [['signed-out'], ['signed-out']]);
  assert.equal(browser.requests.length, requests);
  const keys = Array.from({ length: browser.local.length }, (_, index) => browser.local.key(index)!);
  assert.deepEqual(keys.filter((key) => key.startsWith('ezcv_guest')), []);

  server.signIn(ANN);
  again.leave();
  added.leave();
  const back = await openDoc(id);
  assert.equal(back.text(), 'gõ sau');
  await wait();
  assert.equal(greeting(), 'gõ sau');
  assert.deepEqual(server.active('ann').map((doc) => (doc.content as { greeting: string }).greeting).sort(), ['gõ sau', 'thư mới']);
});

test('without a copy here a letter of an ended session is behind the sign-in page', async (t) => {
  const { server } = await setUp(t);
  server.signIn(null);
  const found = await findLetter('khac', () => true);
  assert.equal(found?.phase, 'missing');
  assert.equal(found?.phase === 'missing' && Boolean(found.signInHref), true);
});

for (const kept of [true, false]) {
  test(`somebody signs in in another tab and ${kept ? 'keeps' : 'does not keep'} the open letter`, async (t) => {
    const { browser, server, openNew } = await setUp(t);
    server.docs.clear();
    clearAllWorkspaceClientData();
    server.signIn({ id: 'guest-0', isAnonymous: true });
    const page = await openNew();
    page.type('khách');
    await wait();
    page.type('khách, sửa');
    await wait();
    const id = page.session.documentId!;

    noteGuestChoice(kept);
    if (kept) server.merge('guest-0', 'ann');
    else server.docs.clear();
    server.signIn(ANN);
    settleGuestWork();
    page.type('gõ sau');
    const requests = browser.requests.length;
    await wait();
    const keys = Array.from({ length: browser.local.length }, (_, index) => browser.local.key(index)!);
    assert.deepEqual(keys.filter((key) => key.startsWith('ezcv_guest:')), []);
    assert.equal(isTextKept(page.session), kept);
    if (kept) {
      assert.equal(page.states.at(-1), 'saved');
      assert.deepEqual(server.active('ann').map((doc) => [doc.id, (doc.content as { greeting: string }).greeting]), [[id, 'gõ sau']]);
    } else {
      assert.deepEqual([page.problems, page.states.at(-1)], [['discarded'], 'discarded']);
      assert.equal(browser.requests.length, requests);
      assert.deepEqual(keys.filter((key) => key.startsWith('ezcv_user:')), []);
    }
  });
}

for (const isDocument of [true, false]) {
  for (const bobKeeps of [true, false]) {
    const name = `${isDocument ? 'saved' : 'not a document yet'}, Bob ${bobKeeps ? 'keeps' : 'does not keep'}`;
    test(`a letter left open by an earlier guest does not follow the next one: ${name}`, async (t) => {
      const { browser, server, openNew } = await setUp(t);
      server.docs.clear();
      clearAllWorkspaceClientData();
      server.signIn({ id: 'guest-a', isAnonymous: true });
      const page = await openNew();
      if (!isDocument) server.before = offline;
      page.type('của người thứ nhất');
      await wait();
      server.before = null;

      const signIn = (guestId: string, user: typeof ANN, kept: boolean) => {
        noteGuestChoice(kept);
        if (kept) server.merge(guestId, user.id);
        else for (const [id, doc] of server.docs) if (doc.userId === guestId) server.docs.delete(id);
        server.signIn(user);
        settleGuestWork();
      };
      signIn('guest-a', ANN, false);
      clearAllWorkspaceClientData();
      server.signIn({ id: 'guest-b', isAnonymous: true });
      createWorkOwner();
      signIn('guest-b', { id: 'bob', rememberMe: true }, bobKeeps);

      page.type('của người thứ nhất, gõ sau');
      await wait();
      page.session.saver.flush();
      await wait();
      assert.deepEqual([page.problems.at(-1), page.states.at(-1), isTextKept(page.session)], ['discarded', 'discarded', false]);
      const stored = Array.from({ length: browser.local.length }, (_, index) => browser.local.getItem(browser.local.key(index)!));
      assert.ok(!JSON.stringify([stored, ...server.docs.values()]).includes('người thứ nhất'));
      assert.equal(page.text(), 'của người thứ nhất, gõ sau');
    });
  }
}

test('sharing toggled in another tab is not a changed text', async (t) => {
  const { server, page, id, greeting, openDoc } = await setUp(t);
  /** The backend dates a document anew for every change, also of its sharing or in the trash. */
  const share = () => {
    const doc = server.docs.get(id)!;
    const updatedAt = new Date(Date.parse(doc.updatedAt) + 5000).toISOString();
    server.docs.set(id, { ...doc, isPublic: !doc.isPublic, updatedAt });
  };
  // Right after this page created it.
  share();
  page.type('hai');
  await wait();
  assert.deepEqual([page.text(), greeting(), page.unsent], ['hai', 'hai', null]);
  page.leave();
  await wait();

  // Opened, and nothing sent from here yet.
  const again = await openDoc(id);
  share();
  again.type('ba');
  await wait();
  assert.deepEqual([again.text(), greeting(), again.unsent], ['ba', 'ba', null]);
  again.leave();
  await wait();

  // Opened with a recovered text.
  server.before = offline;
  const cut = await openDoc(id);
  cut.type('bốn');
  await wait();
  cut.leave();
  cut.session.saver.stop();
  server.before = null;
  const recovered = await openDoc(id);
  share();
  await wait();
  assert.deepEqual([recovered.text(), greeting(), recovered.unsent], ['bốn', 'bốn', null]);
});

test('an offered text that the browser could not store anywhere is only on the page', async (t) => {
  for (const isFull of [true, false]) {
    const { browser, page, changeElsewhere } = await setUp(t);
    assert.equal(isOnlyOnPage(page.session), false);
    changeElsewhere('điện thoại');
    const setItem = browser.local.setItem.bind(browser.local);
    if (isFull) {
      browser.local.setItem = () => {
        throw new Error('QuotaExceededError');
      };
    }
    page.type('laptop');
    await wait();
    assert.equal(page.unsent?.draft.content.greeting, 'laptop');
    // Nothing of the open letter is unsaved, so only this keeps the page from closing silently.
    assert.equal(page.session.saver.hasUnsaved(), false);
    assert.equal(isOnlyOnPage(page.session), isFull);
    browser.local.setItem = setItem;
    page.type('điện thoại, sửa tiếp');
    await wait();
    assert.equal(isOnlyOnPage(page.session), false, 'there was room again');
    page.leave();
    clearAllWorkspaceClientData();
  }
});

test('a letter in the trash is not opened, and can be once it is restored', async (t) => {
  const { browser, server, page, id, openDoc } = await setUp(t);
  page.leave();
  await wait();
  await repo.softDeleteWorkspaceDocument(id);
  const before = browser.requests.length;
  const found = await findLetter(id, () => true);
  assert.ok(found?.phase === 'trashed');
  assert.equal(found.documentId, id);
  assert.deepEqual(browser.requests.slice(before), [`GET /api/v1/documents/${id}`]);
  await repo.restoreWorkspaceDocument(id, found.owner);
  assert.equal((await openDoc(id)).text(), 'đầu tiên');
  assert.equal(server.docs.get(id)?.deletedAt, null);
});

test('an open letter that goes to the trash says so when it is saved, until it is restored', async (t) => {
  const { page, id, greeting, changeElsewhere } = await setUp(t);
  assert.equal(page.isTrashed, false);
  await repo.softDeleteWorkspaceDocument(id);
  page.type('hai');
  await wait();
  assert.deepEqual([greeting(), page.isTrashed, page.states.at(-1)], ['hai', true, 'saved']);
  await repo.restoreWorkspaceDocument(id);
  page.type('ba');
  await wait();
  assert.deepEqual([greeting(), page.isTrashed], ['ba', false]);
  // Changed and trashed elsewhere: the server's letter comes up, and says where it is.
  changeElsewhere('điện thoại');
  await repo.softDeleteWorkspaceDocument(id);
  page.type('bốn');
  await wait();
  assert.deepEqual([page.text(), page.isTrashed], ['điện thoại', true]);
});

test('without "remember me", closing the tab asks once a save has not gone through', async (t) => {
  for (const [rememberMe, isLost] of [[false, true], [true, false]] as const) {
    const { server, page: again } = await setUp(t, { id: 'ann', rememberMe });
    again.type('đang gõ');
    assert.equal(isOnlyOnPage(again.session), false, 'the moment before a save');
    await wait();
    assert.equal(isOnlyOnPage(again.session), false);
    for (const failure of [() => ({ status: 503, body: {} }), () => ({ status: 400, body: { code: 'NO' } })]) {
      server.before = (method: string) => (method === 'PATCH' ? failure() : undefined);
      again.type(`chưa gửi được ${failure().status}`);
      await wait();
      assert.equal(isOnlyOnPage(again.session), isLost, `${failure().status}`);
    }
    server.before = null;
    again.session.saver.retry();
    await wait();
    assert.equal(isOnlyOnPage(again.session), false, 'sent');
    again.leave();
    clearAllWorkspaceClientData();
  }
});

test('a tab that is shown again takes the newer letter, unless it has something unsent', async (t) => {
  const { server, page, changeElsewhere } = await setUp(t);
  await page.session.refresh();
  const before = page.session;
  changeElsewhere('thẻ khác');
  await page.session.refresh();
  assert.equal(page.text(), 'thẻ khác');
  assert.notEqual(page.session, before);
  assert.equal(page.unsent, null);

  page.type('gõ tiếp');
  await wait();
  assert.equal(page.unsent, null, 'the edit starts from the newer one');

  server.before = (method: string) => (method === 'PATCH' ? { status: 503, body: {} } : undefined);
  page.type('chưa gửi được');
  await wait();
  changeElsewhere('mới nữa');
  await page.session.refresh();
  assert.equal(page.text(), 'chưa gửi được');
});

test('a new letter that the server refused is asked about after it was left', async (t) => {
  for (const [rememberMe, isLost] of [[false, true], [true, false]] as const) {
    const { server, openNew, page } = await setUp(t, { id: 'ann', rememberMe });
    page.leave();
    watchTabOnlyWork();
    const isAsked = () => !window.dispatchEvent(new Event('beforeunload', { cancelable: true }));
    assert.equal(isAsked(), false);
    server.before = (method: string) => (method === 'POST' ? { status: 400, body: { code: 'NO' } } : undefined);
    const letter = await openNew();
    letter.type('bị từ chối');
    assert.equal(isAsked(), false, 'the moment before a save');
    await wait();
    letter.leave();
    await wait();
    assert.equal(isAsked(), isLost);
    letter.session.saver.stop();
    clearAllWorkspaceClientData();
    assert.equal(isAsked(), false, 'cleared');
  }
});
