/** The job post pasted for a letter: it stays with the letter and with whoever pasted it. */

import assert from 'node:assert/strict';
import test, { beforeEach, type TestContext } from 'node:test';

import { resolveSourceImports, stubBrowser } from '../../../../lib/workspace/__tests__/stub-browser.ts';
import { stubServer } from '../../../../lib/workspace/__tests__/stub-server.ts';

resolveSourceImports();
const { createJobPostKeeper } = await import('../letter-job-post.ts');
const { findLetter, findNewLetter, startLetter } = await import('../letter-opening.ts');
const { releaseLetter } = await import('../letter-lock.ts');
const { continueAsGuest } = await import('../../../../lib/auth/ended-session.ts');
const storage = await import('../../../../lib/workspace/storage.ts');
const { recordDocumentMoves } = await import('../../../../lib/workspace/document-moves.ts');

const ANN = { id: 'ann', rememberMe: true };
const BOB = { id: 'bob', rememberMe: true };
const POST = 'Tuyển kế toán trưởng';
const settled = () => new Promise((resolve) => setTimeout(resolve, 30));

beforeEach(() => {
  continueAsGuest();
  storage.clearAllWorkspaceClientData();
});

function setUp(t: TestContext) {
  const browser = stubBrowser(t);
  const server = stubServer(browser);
  server.signIn(ANN);
  const start = ({ letter, options }: Awaited<ReturnType<typeof findNewLetter>>) => {
    const nothing = () => {};
    const screen = {
      showState: nothing, showSavedAs: nothing, showTrashed: nothing, reopen: nothing, tellProblem: nothing, clearProblem: nothing,
    };
    const session = startLetter(letter, options, screen, { delayMs: 0 });
    t.after(() => {
      session.saver.stop();
      releaseLetter(session.letter.id);
    });
    return session;
  };
  const openNew = async () => start(await findNewLetter('Thư'));
  const openDoc = async (id: string) => {
    const found = await findLetter(id, () => true);
    assert.ok(found?.phase === 'found');
    return start(found);
  };
  /** Off to the packs and the bank: the page unmounts. */
  const paste = (session: ReturnType<typeof start>, text: string) => {
    const keeper = createJobPostKeeper(session);
    keeper.change(text);
    keeper.flush();
    return keeper;
  };
  const save = async (session: ReturnType<typeof start>) => {
    session.letter = { ...session.letter, title: 'Thư kế toán', updatedAt: new Date().toISOString() };
    session.saver.edit(session.letter);
    await settled();
    assert.ok(session.documentId);
    return session.documentId;
  };
  return { browser, server, openNew, openDoc, paste, save };
}
const textOf = (session: Parameters<typeof createJobPostKeeper>[0]) => createJobPostKeeper(session).text;

test('a letter that is not a document yet is found again by its job post', async (t) => {
  const { openNew, paste } = setUp(t);
  const session = await openNew();
  paste(session, POST);
  // Open in another tab, it is that one's.
  const other = await openNew();
  assert.notEqual(other.letter.id, session.letter.id);
  assert.equal(textOf(other), '');
  releaseLetter(session.letter.id);
  await settled();
  assert.equal(textOf(await openNew()), POST);
});

test('it goes along when the letter becomes a document, also text that was not stored yet', async (t) => {
  const { openNew, openDoc, paste, save } = setUp(t);
  const session = await openNew();
  const keeper = paste(session, POST);
  keeper.change(`${POST}, Hà Nội`);
  const id = await save(session);
  assert.equal(textOf(await openDoc(id)), POST);
  keeper.flush();
  assert.equal(textOf(await openDoc(id)), `${POST}, Hà Nội`);
  assert.equal(textOf(await openNew()), '');

  storage.moveDocumentScopedData(id, 'moi');
  recordDocumentMoves([{ id, to: 'moi', updatedAt: null }]);
  assert.equal(textOf(session), `${POST}, Hà Nội`);
  keeper.change('');
  keeper.flush();
  assert.equal(textOf(session), '');
});

test('each letter and each person has their own', async (t) => {
  const { browser, server, openNew, paste, save } = setUp(t);
  const session = await openNew();
  const keeper = paste(session, POST);
  const id = await save(session);
  assert.equal(textOf(await openNew()), '');
  // The session ends while the page is open: what is typed stays with Ann.
  browser.signIn(null);
  keeper.change('của Ann');
  keeper.flush();
  server.signIn(BOB);
  const bobs = await openNew();
  assert.equal(textOf(bobs), '');
  assert.equal(textOf({ ...bobs, documentId: id }), '');
  server.signIn(ANN);
  assert.equal(textOf(session), 'của Ann');
});

test('after signing out nothing of it is left or written', async (t) => {
  const { browser, openNew, paste } = setUp(t);
  const session = await openNew();
  const keeper = paste(session, POST);
  keeper.change(`${POST} nữa`);
  storage.clearAllWorkspaceClientData();
  keeper.end();
  keeper.change(POST);
  keeper.flush();
  const values = Array.from({ length: browser.local.length }, (_, i) => browser.local.getItem(browser.local.key(i)!));
  assert.doesNotMatch(values.join('\n'), /kế toán/);
});

test('a browser without room changes nothing else', async (t) => {
  const { browser, openNew } = setUp(t);
  const session = await openNew();
  browser.local.setItem = () => {
    throw new DOMException('full', 'QuotaExceededError');
  };
  const keeper = createJobPostKeeper(session);
  keeper.change(POST);
  assert.doesNotThrow(() => keeper.flush());
});
